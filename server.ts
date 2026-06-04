/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import http from 'http';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import { ClipboardItem, SharedFile, Peer, SyncMessage } from './src/types';

const app = express();
const server = http.createServer(app);
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;

// Maximum number of items in in-memory room clipboards to prevent crashes
const MAX_CLIPBOARD_ITEMS = 25;
const MAX_FILES = 10;
const FILE_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes auto-expiry for files

interface RoomState {
  roomId: string;
  clipboard: ClipboardItem[];
  files: (SharedFile & { uploadedAt: number })[];
  peers: Map<string, { ws: WebSocket; name: string; deviceType: string; lastSeen: number }>;
}

const rooms = new Map<string, RoomState>();

// Helper to get or create a room
function getOrCreateRoom(roomId: string): RoomState {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      roomId,
      clipboard: [],
      files: [],
      peers: new Map()
    };
    rooms.set(roomId, room);
  }
  return room;
}

// Helper to clean up expired files and empty rooms
function performCleanup() {
  const now = Date.now();
  for (const [roomId, room] of rooms.entries()) {
    // 1. Remove expired files
    const originalFileCount = room.files.length;
    room.files = room.files.filter(f => {
      const isExpired = now - f.uploadedAt > FILE_EXPIRY_MS;
      if (isExpired) {
        console.log(`[GhostSync] Expired file deleted in room ${roomId}: ${f.id}`);
      }
      return !isExpired;
    });

    // Notify peers if files were purged
    if (room.files.length !== originalFileCount && room.peers.size > 0) {
      broadcastToRoom(roomId, {
        type: 'init',
        roomId,
        senderId: 'server',
        peers: getRoomPeersList(room),
        clipboard: room.clipboard,
        files: room.files
      });
    }

    // 2. Clear inactive/empty rooms
    if (room.peers.size === 0 && room.clipboard.length === 0 && room.files.length === 0) {
      rooms.delete(roomId);
      console.log(`[GhostSync] Cleanup deleted empty room ${roomId}`);
    }
  }
}

// Run cleanup every 1 minute
setInterval(performCleanup, 60 * 1000);

// Helper to get list of active peers in a room format
function getRoomPeersList(room: RoomState): Peer[] {
  const peerList: Peer[] = [];
  for (const [id, value] of room.peers.entries()) {
    peerList.push({
      id,
      name: value.name,
      deviceType: value.deviceType as any,
      lastSeen: value.lastSeen
    });
  }
  return peerList;
}

// Broadcast message to all WebSocket connections in a room
function broadcastToRoom(roomId: string, message: SyncMessage, excludeSocket?: WebSocket) {
  const room = rooms.get(roomId);
  if (!room) return;

  const payload = JSON.stringify(message);
  for (const [peerId, peer] of room.peers.entries()) {
    if (peer.ws !== excludeSocket && peer.ws.readyState === WebSocket.OPEN) {
      peer.ws.send(payload);
    }
  }
}

// Initialize WebSocket server
const wss = new WebSocketServer({ noServer: true });

wss.on('connection', (ws: WebSocket) => {
  let currentRoomId: string | null = null;
  let currentPeerId: string | null = null;

  ws.on('message', (messageBuffer) => {
    try {
      const data: SyncMessage = JSON.parse(messageBuffer.toString());
      
      switch (data.type) {
        case 'hello': {
          const { roomId, senderId, senderName, deviceType } = data;
          if (!roomId || !senderId) return;

          currentRoomId = roomId;
          currentPeerId = senderId;

          const room = getOrCreateRoom(roomId);
          
          // Store peer connection
          room.peers.set(senderId, {
            ws,
            name: senderName || 'Anonymous',
            deviceType: deviceType || 'unknown',
            lastSeen: Date.now()
          });

          console.log(`[GhostSync] Peer joined: ${senderName} (${deviceType}) in Room: ${roomId}`);

          // Send current state only to the joined peer
          const initMsg: SyncMessage = {
            type: 'init',
            roomId,
            senderId: 'server',
            peers: getRoomPeersList(room),
            clipboard: room.clipboard,
            files: room.files.map(({ uploadedAt, ...f }) => f) // strip server timestamp
          };
          ws.send(JSON.stringify(initMsg));

          // Broadcast to other peers that a new peer has joined
          broadcastToRoom(roomId, {
            type: 'peer_joined',
            roomId,
            senderId,
            peers: getRoomPeersList(room)
          }, ws);
          break;
        }

        case 'clipboard_sync': {
          if (!currentRoomId || !currentPeerId || !data.item) return;
          const room = getOrCreateRoom(currentRoomId);
          
          // Prepend new item (stack style, newest first)
          room.clipboard.unshift(data.item);
          
          // Trim to max length to avoid infinite memory growth
          if (room.clipboard.length > MAX_CLIPBOARD_ITEMS) {
            room.clipboard = room.clipboard.slice(0, MAX_CLIPBOARD_ITEMS);
          }

          // Broadcast to everyone else
          broadcastToRoom(currentRoomId, {
            type: 'clipboard_sync',
            roomId: currentRoomId,
            senderId: currentPeerId,
            item: data.item
          }, ws);
          break;
        }

        case 'file_sync': {
          if (!currentRoomId || !currentPeerId || !data.file) return;
          const room = getOrCreateRoom(currentRoomId);

          // Add file with standard uploadedAt timestamp for expiration filtering
          const fileEntry = {
            ...data.file,
            uploadedAt: Date.now()
          };

          room.files.unshift(fileEntry);

          if (room.files.length > MAX_FILES) {
            room.files = room.files.slice(0, MAX_FILES);
          }

          // Broadcast to everyone else
          broadcastToRoom(currentRoomId, {
            type: 'file_sync',
            roomId: currentRoomId,
            senderId: currentPeerId,
            file: data.file
          }, ws);
          break;
        }

        case 'clipboard_clear': {
          if (!currentRoomId || !currentPeerId) return;
          const room = rooms.get(currentRoomId);
          if (room) {
            room.clipboard = [];
            broadcastToRoom(currentRoomId, {
              type: 'clipboard_clear',
              roomId: currentRoomId,
              senderId: currentPeerId
            });
          }
          break;
        }

        case 'file_delete': {
          const { targetFileId } = data;
          if (!currentRoomId || !currentPeerId || !targetFileId) return;
          const room = rooms.get(currentRoomId);
          if (room) {
            room.files = room.files.filter(f => f.id !== targetFileId);
            broadcastToRoom(currentRoomId, {
              type: 'file_delete',
              roomId: currentRoomId,
              senderId: currentPeerId,
              targetFileId
            });
          }
          break;
        }

        case 'ping': {
          ws.send(JSON.stringify({ type: 'pong', roomId: currentRoomId || '', senderId: 'server' }));
          if (currentRoomId && currentPeerId) {
            const room = rooms.get(currentRoomId);
            const peer = room?.peers.get(currentPeerId);
            if (peer) {
              peer.lastSeen = Date.now();
            }
          }
          break;
        }
      }
    } catch (err) {
      console.error('[GhostSync] Failed to process WebSocket message', err);
    }
  });

  ws.on('close', () => {
    if (currentRoomId && currentPeerId) {
      const room = rooms.get(currentRoomId);
      if (room) {
        room.peers.delete(currentPeerId);
        console.log(`[GhostSync] Peer disconnected: ${currentPeerId} from Room: ${currentRoomId}`);
        
        // Notify remaining peers
        broadcastToRoom(currentRoomId, {
          type: 'peer_left',
          roomId: currentRoomId,
          senderId: currentPeerId,
          peers: getRoomPeersList(room)
        });
      }
    }
  });
});

// Upgrade HTTP server connections to WebSockets
server.on('upgrade', (request, socket, head) => {
  const { pathname } = new URL(request.url || '', `http://${request.headers.host}`);
  if (pathname === '/ws' || pathname === '/ws/') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Health check API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    active_rooms: rooms.size,
    timestamp: Date.now()
  });
});

// Server integration with Vite or production file serving
async function initializeServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`[GhostSync Server] Running on http://localhost:${PORT}`);
  });
}

initializeServer();
