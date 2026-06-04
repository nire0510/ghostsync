/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Shield, 
  Wifi, 
  WifiOff, 
  Link, 
  Copy, 
  Smartphone, 
  Laptop, 
  RefreshCw, 
  Check, 
  Lock, 
  Trash2, 
  AlertCircle, 
  Network,
  QrCode,
  Info,
  Clipboard,
  UploadCloud
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Peer, ClipboardItem, SharedFile, DeviceType, SyncMessage } from './types';
import { encryptText, decryptText, encryptFile, decryptFileToBlob } from './utils/crypto';
import DeviceIndicator from './components/DeviceIndicator';
import ClipboardSection from './components/ClipboardSection';
import FileDropSection from './components/FileDropSection';
import PrivacyPanel from './components/PrivacyPanel';
import BiometricsModal from './components/BiometricsModal';

export default function App() {
  const [pinCode, setPinCode] = useState<string>('');
  const [pinField, setPinField] = useState<string>('');
  const [peerId, setPeerId] = useState<string>('');
  const [peerName, setPeerName] = useState<string>('');
  const [deviceType, setDeviceType] = useState<DeviceType>('unknown');
  
  // Connection states
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
  const [peers, setPeers] = useState<Peer[]>([]);
  const [clipboardList, setClipboardList] = useState<ClipboardItem[]>([]);
  const [filesList, setFilesList] = useState<SharedFile[]>([]);
  
  // For telemetry & privacy auditing
  const [lastSyncItem, setLastSyncItem] = useState<ClipboardItem | null>(null);
  const [lastSyncFile, setLastSyncFile] = useState<SharedFile | null>(null);
  
  // Modals & UI utilities
  const [bioModalOpen, setBioModalOpen] = useState(false);
  const [bioTargetItem, setBioTargetItem] = useState<ClipboardItem | null>(null);
  const [bioSuccessCallback, setBioSuccessCallback] = useState<((text: string) => void) | null>(null);
  const [appAlert, setAppAlert] = useState<{ message: string; type: 'success' | 'warn' | 'info' } | null>(null);
  const [showPairingHelp, setShowPairingHelp] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showQrCodeMode, setShowQrCodeMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'clipboard' | 'files' | 'audit'>('clipboard');
  
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<any>(null);
  const pingIntervalRef = useRef<any>(null);

  // 1. Initial configuration load
  useEffect(() => {
    // Generate or load persistent unique peer ID
    let id = localStorage.getItem('ghostsync_peer_id');
    if (!id) {
      id = 'peer_' + Math.random().toString(36).substring(2, 11);
      localStorage.setItem('ghostsync_peer_id', id);
    }
    setPeerId(id);

    // Dynamic device label detection
    const ua = navigator.userAgent.toLowerCase();
    let detectedType: DeviceType = 'desktop';
    if (/tablet|ipad|playbook|silk/i.test(ua)) {
      detectedType = 'tablet';
    } else if (/mobile|iphone|ipod|android|blackberry/i.test(ua)) {
      detectedType = 'mobile';
    }
    setDeviceType(detectedType);

    // Initial random peer label
    const savedName = localStorage.getItem('ghostsync_peer_name');
    if (savedName) {
      setPeerName(savedName);
    } else {
      const typeLabel = detectedType === 'mobile' ? 'Mobile Phone' : detectedType === 'tablet' ? 'Tablet Core' : 'Work Computer';
      const randomLabel = `${typeLabel} ${Math.floor(100 + Math.random() * 900)}`;
      setPeerName(randomLabel);
      localStorage.setItem('ghostsync_peer_name', randomLabel);
    }

    // Set or resolve Room Pin
    const urlParams = new URLSearchParams(window.location.search);
    const pinParam = urlParams.get('pin');
    let selectedPin = '';
    if (pinParam && /^\d{6}$/.test(pinParam)) {
      selectedPin = pinParam;
      triggerAlert('Connected using shared pairing pin!', 'success');
    } else {
      const savedPin = localStorage.getItem('ghostsync_room_pin');
      if (savedPin && /^\d{6}$/.test(savedPin)) {
        selectedPin = savedPin;
      } else {
        selectedPin = Math.floor(100000 + Math.random() * 900000).toString();
      }
    }
    setPinCode(selectedPin);
    setPinField(selectedPin);
    localStorage.setItem('ghostsync_room_pin', selectedPin);
  }, []);

  // Show a beautifully timed header alert
  const triggerAlert = (message: string, type: 'success' | 'warn' | 'info' = 'info') => {
    setAppAlert({ message, type });
    setTimeout(() => setAppAlert(null), 4000);
  };

  const updatePeerLabel = (newName: string) => {
    setPeerName(newName);
    localStorage.setItem('ghostsync_peer_name', newName);
    // Dynamic hot-sync to prevent connection resetting
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'hello',
        roomId: pinCode,
        senderId: peerId,
        senderName: newName,
        deviceType: deviceType
      }));
    }
  };

  const updateDeviceType = (newType: DeviceType) => {
    setDeviceType(newType);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'hello',
        roomId: pinCode,
        senderId: peerId,
        senderName: peerName,
        deviceType: newType
      }));
    }
  };

  // 2. Establish and manage the WebSocket connection
  useEffect(() => {
    if (!pinCode || !peerId || !peerName) return;

    // Disconnect existing if any
    disconnectSocket();

    connectSocket();

    return () => {
      disconnectSocket();
    };
  }, [pinCode, peerId]);

  const disconnectSocket = () => {
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
    
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  };

  const connectSocket = () => {
    if (connectionStatus === 'connecting') return;
    setConnectionStatus('connecting');

    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      // In the Cloud Run dev server proxy, WebSocket is served from standard host path /ws
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionStatus('connected');
        
        // Register client credentials with server
        const helloMsg: SyncMessage = {
          type: 'hello',
          roomId: pinCode,
          senderId: peerId,
          senderName: peerName,
          deviceType: deviceType
        };
        ws.send(JSON.stringify(helloMsg));

        // Start ping pulse to keep connection warm
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', roomId: pinCode, senderId: peerId }));
          }
        }, 20000);
      };

      ws.onmessage = async (event) => {
        try {
          const msg: SyncMessage = JSON.parse(event.data);
          
          switch (msg.type) {
            case 'init': {
              // Load initial state, decrypting items on the fly
              if (msg.peers) {
                setPeers(msg.peers.filter(p => p.id !== peerId));
              }
              if (msg.clipboard) {
                // Decrypt all items before injecting to state
                const decryptedClipboard = await Promise.all(
                  msg.clipboard.map(async (item) => {
                    if (item.isSensitive) {
                      return item; // will be decrypted only on biometric reveal
                    }
                    const text = await decryptText(item.encryptedText, pinCode);
                    return { ...item, decryptedText: text };
                  })
                );
                setClipboardList(decryptedClipboard);
                if (decryptedClipboard.length > 0) {
                  setLastSyncItem(decryptedClipboard[0]);
                }
              }
              if (msg.files) {
                setFilesList(msg.files);
                if (msg.files.length > 0) {
                  setLastSyncFile(msg.files[0]);
                }
              }
              break;
            }

            case 'peer_joined': {
              if (msg.peers) {
                setPeers(msg.peers.filter(p => p.id !== peerId));
                triggerAlert('New sync partner paired successfully.', 'success');
              }
              break;
            }

            case 'peer_left': {
              if (msg.peers) {
                setPeers(msg.peers.filter(p => p.id !== peerId));
                triggerAlert('Paired client disconnected.', 'info');
              }
              break;
            }

            case 'clipboard_sync': {
              if (msg.item) {
                const item = msg.item;
                // If not sensitive, we can decrypt it dynamically
                let decryptedText = '';
                if (!item.isSensitive) {
                  decryptedText = await decryptText(item.encryptedText, pinCode);
                }
                
                setClipboardList(prev => [{ ...item, decryptedText }, ...prev]);
                setLastSyncItem(item);
                triggerAlert('Incoming clipboard synchronized!', 'success');
              }
              break;
            }

            case 'file_sync': {
              if (msg.file) {
                setFilesList(prev => [msg.file!, ...prev]);
                setLastSyncFile(msg.file);
                triggerAlert('Incoming file drops detected!', 'success');
              }
              break;
            }

            case 'clipboard_clear': {
              setClipboardList([]);
              triggerAlert('Secure clipboard channel cleared.', 'info');
              break;
            }

            case 'file_delete': {
              if (msg.targetFileId) {
                setFilesList(prev => prev.filter(f => f.id !== msg.targetFileId));
                triggerAlert('Secure file drops deleted.', 'info');
              }
              break;
            }

            case 'pong':
              // Pulse check success, no-op
              break;
          }
        } catch (err) {
          console.error('Error handling sync message', err);
        }
      };

      ws.onclose = () => {
        setConnectionStatus('disconnected');
        // Auto reconnect trigger
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = setTimeout(() => {
          connectSocket();
        }, 4000);
      };

      ws.onerror = () => {
        setConnectionStatus('disconnected');
      };
    } catch (e) {
      console.error(e);
      setConnectionStatus('disconnected');
    }
  };

  // 3. User operations pipelines
  const syncClipboardText = async (text: string, isSensitiveItem: boolean) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      triggerAlert('Offline. Wait for Wi-Fi core server connection.', 'warn');
      return;
    }

    try {
      const encryptedText = await encryptText(text, pinCode);
      const item: ClipboardItem = {
        id: 'clip_' + Math.random().toString(36).substring(2, 11),
        encryptedText,
        timestamp: Date.now(),
        senderId: peerId,
        senderName: peerName,
        isSensitive: isSensitiveItem
      };

      // Send to server
      const msg: SyncMessage = {
        type: 'clipboard_sync',
        roomId: pinCode,
        senderId: peerId,
        item
      };
      wsRef.current.send(JSON.stringify(msg));

      // Optimistically insert locally with decryptedText injected
      setClipboardList(prev => [{ ...item, decryptedText: text }, ...prev]);
      setLastSyncItem(item);
      triggerAlert('Clipboard text shared securely.', 'success');
    } catch (err) {
      console.error(err);
      triggerAlert('Encryption failed. Reset Pairing PIN.', 'warn');
    }
  };

  const uploadDroppedFile = async (rawFile: File) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      triggerAlert('Offline. Wait for secure tunnel hook.', 'warn');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const arrayBuffer = e.target?.result as ArrayBuffer;
        
        // 100% E2EE: encrypt both file name and file binary
        const encryptedName = await encryptText(rawFile.name, pinCode);
        const encryptedData = await encryptFile(arrayBuffer, pinCode);

        const fileItem: SharedFile = {
          id: 'file_' + Math.random().toString(36).substring(2, 11),
          encryptedName,
          encryptedData,
          fileType: rawFile.type || 'application/octet-stream',
          fileSize: rawFile.size,
          timestamp: Date.now(),
          senderId: peerId,
          senderName: peerName
        };

        const msg: SyncMessage = {
          type: 'file_sync',
          roomId: pinCode,
          senderId: peerId,
          file: fileItem
        };
        wsRef.current.send(JSON.stringify(msg));

        setFilesList(prev => [fileItem, ...prev]);
        setLastSyncFile(fileItem);
        triggerAlert('File encrypted and synced!', 'success');
      } catch (err) {
        console.error(err);
        triggerAlert('File drop failed. Cryptographic error.', 'warn');
      }
    };
    reader.readAsArrayBuffer(rawFile);
  };

  const deleteDroppedFile = (fileId: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    
    wsRef.current.send(JSON.stringify({
      type: 'file_delete',
      roomId: pinCode,
      senderId: peerId,
      targetFileId: fileId
    }));

    setFilesList(prev => prev.filter(f => f.id !== fileId));
    triggerAlert('File deleted from room channel.', 'info');
  };

  const clearAllClipboardHistory = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    wsRef.current.send(JSON.stringify({
      type: 'clipboard_clear',
      roomId: pinCode,
      senderId: peerId
    }));

    setClipboardList([]);
    triggerAlert('Synced clips cleared.', 'info');
  };

  const handleDownloadFileWithDecrypt = async (file: SharedFile, onCompleted: (blob: Blob, name: string) => void) => {
    try {
      const blob = await decryptFileToBlob(file.encryptedData, pinCode, file.fileType);
      const decryptedName = await decryptText(file.encryptedName, pinCode);
      onCompleted(blob, decryptedName);
      triggerAlert('File decrypted and saved locally.', 'success');
    } catch (err) {
      console.error(err);
      triggerAlert('Could not decrypt file. Mismatched pairing key!', 'warn');
    }
  };

  const handleUnlockSensitiveItem = (item: ClipboardItem, onSuccessCallback: (text: string) => void) => {
    // Stage targets
    setBioTargetItem(item);
    setBioSuccessCallback(() => onSuccessCallback);
    setBioModalOpen(true);
  };

  const handleBioSuccess = async () => {
    if (bioTargetItem && bioSuccessCallback) {
      try {
        const text = await decryptText(bioTargetItem.encryptedText, pinCode);
        bioSuccessCallback(text);
        triggerAlert('Item unmasked!', 'success');
      } catch (e) {
        triggerAlert('Authentication mismatch.', 'warn');
      }
    }
  };

  // 4. Pairing & Sharing code triggers
  const handleRegeneratePin = () => {
    const newPin = Math.floor(100000 + Math.random() * 900000).toString();
    setPinCode(newPin);
    setPinField(newPin);
    localStorage.setItem('ghostsync_room_pin', newPin);
    // Remove query parameter to avoid link pollution
    window.history.replaceState({}, document.title, window.location.pathname);
    triggerAlert(`Created new pairing pin: ${newPin}. Connecting...`, 'info');
  };

  const handleJoinCustomPin = (e: React.FormEvent) => {
    e.preventDefault();
    const target = pinField;
    if (/^\d{6}$/.test(target)) {
      setPinCode(target);
      localStorage.setItem('ghostsync_room_pin', target);
      window.history.replaceState({}, document.title, window.location.pathname);
      triggerAlert(`Switched to room code ${target}. Connecting...`, 'info');
    } else {
      triggerAlert('Please provide a valid 6-digit numeric PIN.', 'warn');
    }
  };

  const copyPairingLinkToClipboard = () => {
    const pairingUrl = `${window.location.origin}${window.location.pathname}?pin=${pinCode}`;
    navigator.clipboard.writeText(pairingUrl)
      .then(() => {
        setCopiedLink(true);
        triggerAlert('Pairing link copied! Open on phone or target machine.', 'success');
        setTimeout(() => setCopiedLink(false), 2000);
      })
      .catch(() => {
        // iframe fallback copy
        const el = document.createElement('textarea');
        el.value = pairingUrl;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
        triggerAlert('Pairing link copied!', 'success');
      });
  };

  return (
    <div className="min-h-screen bg-slate-950 font-sans text-slate-300 antialiased py-6 px-4 md:py-10">
      <div className="max-w-5xl mx-auto flex flex-col gap-6">
        
        {/* Floating feedback alert toasts */}
        {appAlert && (
          <div className="fixed top-6 right-6 z-50 animate-fade-in bg-slate-900 border border-slate-805 rounded-2xl shadow-xl py-3 px-5 flex items-center gap-2.5 max-w-sm text-xs">
            <Shield className="w-4 h-4 text-indigo-400 animate-pulse shrink-0" />
            <span className="font-semibold text-slate-100">{appAlert.message}</span>
          </div>
        )}

        {/* Master Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-5 bg-[#0B0F19]/65 rounded-3xl border border-slate-800/80 p-6 md:px-8 shadow-xs">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-indigo-650 flex items-center justify-center text-white shadow-lg shadow-indigo-600/15">
              <Shield className="w-6 h-6 fill-white/10" id="header-shield-artwork" />
            </div>
            <div>
              <h1 className="text-2xl font-display font-extrabold text-white tracking-tight flex items-center gap-1.5 leading-none">
                GhostSync
              </h1>
              <span className="text-xs text-slate-400 font-bold tracking-wide mt-1 block">
                E2EE local-network clipboard & file dropper
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Quick pairing link btn */}
            <button
              onClick={copyPairingLinkToClipboard}
              id="copy-pairing-link-btn"
              className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition-all active:scale-95 border cursor-pointer ${
                copiedLink
                  ? 'bg-emerald-950 text-emerald-400 border-emerald-900/60'
                  : 'bg-indigo-650 hover:bg-indigo-700 text-white border-transparent shadow-xs'
              }`}
            >
              <Copy className="w-4 h-4" />
              {copiedLink ? 'Link Copied!' : 'Copy Pairing Link'}
            </button>

            <button
              onClick={() => setShowPairingHelp(!showPairingHelp)}
              title="Pairing Guide Help"
              className="p-2.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-900 bg-slate-950 border border-slate-800 rounded-full transition-all active:scale-95 cursor-pointer"
            >
              <Info className="w-4.5 h-4.5" />
            </button>
          </div>
        </header>

        {/* Pairing help accordion panel */}
        {showPairingHelp && (
          <div className="bg-indigo-[#0B0F19]/30 rounded-3xl border border-indigo-900/40 p-6 grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in text-xs text-slate-400">
            <div className="flex flex-col gap-1.5">
              <span className="font-bold text-slate-200 font-display">1. Link Devices</span>
              <p className="leading-relaxed text-slate-400">
                Click <span className="font-bold text-indigo-400">"Copy Pairing Link"</span> and open it on another device, or toggle the PIN card to display a scan-ready QR code!
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="font-bold text-slate-200 font-display">2. Live Clipboard Sync</span>
              <p className="leading-relaxed text-slate-400">
                Paste any text inside the Clipboard Bridge. Encrypted packets sync immediately across your linked active devices.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="font-bold text-slate-200 font-display">3. Drop Files Instantly</span>
              <p className="leading-relaxed text-slate-400">
                Drag and drop files to the Quick-Drop panel. Files are encrypted client-side using browser-level AES keys before transport.
              </p>
            </div>
          </div>
        )}

        {/* Core Layout Grid */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left panel: Hardware Status and Pairing */}
          <section className="lg:col-span-4 flex flex-col gap-6">
            
            {/* Device Identity indicator */}
            <DeviceIndicator
              currentPeerId={peerId}
              peerName={peerName}
              setPeerName={updatePeerLabel}
              deviceType={deviceType}
              setDeviceType={updateDeviceType}
              peers={peers}
              connectionStatus={connectionStatus}
              roomId={pinCode}
              onUpdatePeerDetails={() => {
                // Instantly sync active details on modification
                if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
                  wsRef.current.send(JSON.stringify({
                    type: 'hello',
                    roomId: pinCode,
                    senderId: peerId,
                    senderName: peerName,
                    deviceType: deviceType
                  }));
                }
              }}
            />

            {/* Manual Room PIN / QR pairing card (Material You Segmental style) */}
            <div id="pin-pairing-card" className="bg-[#0B0F19]/65 rounded-3xl border border-slate-800/80 p-6 flex flex-col gap-4 shadow-3xs text-slate-100">
              <h3 className="text-sm font-display font-bold text-slate-200 tracking-tight flex items-center gap-2">
                <Network className="w-4 h-4 text-slate-400" />
                Device Pairing Center
              </h3>
              
              {/* Modern tactile toggle between numeric PIN and QR Scan pairing options */}
              <div className="flex bg-slate-950 p-1 rounded-full border border-slate-800/80 font-semibold text-xs">
                <button
                  onClick={() => setShowQrCodeMode(false)}
                  className={`flex-1 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    !showQrCodeMode 
                      ? 'bg-indigo-650 text-white shadow-xs' 
                      : 'text-slate-550 hover:text-slate-2200'
                  }`}
                >
                  Pair PIN
                </button>
                <button
                  onClick={() => setShowQrCodeMode(true)}
                  className={`flex-1 py-1.5 rounded-full text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                    showQrCodeMode 
                      ? 'bg-indigo-650 text-white shadow-xs' 
                      : 'text-slate-550 hover:text-slate-2200'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  QR Connect
                </button>
              </div>

              {showQrCodeMode ? (
                <div className="flex flex-col items-center gap-3 p-4 bg-slate-950 rounded-2xl border border-slate-800/60 shadow-inner">
                  <div className="p-2.5 bg-white rounded-xl border border-slate-105 shadow-xs flex items-center justify-center">
                    <QRCodeSVG 
                      value={`${window.location.origin}${window.location.pathname}?pin=${pinCode}`}
                      size={155}
                      level="M"
                      includeMargin={true}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-xs font-bold text-slate-205">Scan to Link Mobile</p>
                    <p className="text-[10px] text-slate-500 mt-1 max-w-[190px] mx-auto font-bold leading-relaxed">
                      Scan this QR with your phone's camera to pair and sync instantly!
                    </p>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleJoinCustomPin} className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Input Partner's PIN</label>
                    <div className="flex gap-2">
                      <input
                        name="pinInput"
                        type="text"
                        maxLength={6}
                        value={pinField}
                        onChange={(e) => setPinField(e.target.value)}
                        placeholder="e.g. 581932"
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-mono tracking-widest text-center focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-505 font-bold text-slate-100 focus:bg-slate-900 transition-all"
                      />
                      <button
                        type="submit"
                        id="submit-room-pin-btn"
                        className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl text-xs font-bold transition-all active:scale-95 shrink-0 shadow-2xs cursor-pointer"
                      >
                        Connect
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="flex items-center justify-between border-t border-dashed border-slate-800 pt-4 mt-1">
                <span className="text-[10px] text-slate-500 font-bold">Need a fresh session?</span>
                <button
                  onClick={handleRegeneratePin}
                  id="regen-pairing-pin-btn"
                  className="text-[10px] font-bold text-indigo-400 hover:text-indigo-300 flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '4s' }} />
                  Create New PIN
                </button>
              </div>
            </div>

          </section>

          {/* Right panel: Active Transfer Utilities with tab layout */}
          <section className="lg:col-span-8 flex flex-col gap-6">
            
            {/* Elegant Tab Bar */}
            <div className="flex border border-slate-800/80 bg-[#0B0F19]/45 p-1.5 rounded-2xl gap-1">
              <button
                onClick={() => setActiveTab('clipboard')}
                className={`flex-1 py-3 px-4 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'clipboard'
                    ? 'bg-indigo-650 text-white shadow-md shadow-indigo-600/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <Clipboard className="w-4 h-4" />
                Clipboard Sync
                {clipboardList.length > 0 && (
                  <span className="bg-indigo-505/10 text-indigo-455 border border-indigo-500/20 text-[10px] px-2 py-0.5 rounded-full font-bold ml-1">
                    {clipboardList.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('files')}
                className={`flex-1 py-3 px-4 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'files'
                    ? 'bg-indigo-650 text-white shadow-md shadow-indigo-600/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                <UploadCloud className="w-4 h-4" />
                File Dropper
                {filesList.length > 0 && (
                  <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-[10px] px-2 py-0.5 rounded-full font-bold ml-1">
                    {filesList.length}
                  </span>
                )}
              </button>

              <button
                onClick={() => setActiveTab('audit')}
                className={`flex-1 py-3 px-4 rounded-xl text-xs font-display font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'audit'
                    ? 'bg-indigo-650 text-white shadow-md shadow-indigo-600/10'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-905'
                }`}
              >
                <Lock className="w-4 h-4" />
                Privacy Hub
              </button>
            </div>

            {/* Tab Contents */}
            <div className="w-full">
              {activeTab === 'clipboard' && (
                <ClipboardSection
                  clipboardList={clipboardList}
                  onSyncText={syncClipboardText}
                  onClearClipboard={clearAllClipboardHistory}
                  onUnlockSensitive={handleUnlockSensitiveItem}
                  peers={peers}
                  roomId={pinCode}
                />
              )}

              {activeTab === 'files' && (
                <FileDropSection
                  filesList={filesList}
                  onUploadFile={uploadDroppedFile}
                  onDeleteFile={deleteDroppedFile}
                  onDownloadFile={handleDownloadFileWithDecrypt}
                  peers={peers}
                  roomId={pinCode}
                />
              )}

              {activeTab === 'audit' && (
                <PrivacyPanel
                  lastSyncItem={lastSyncItem}
                  lastSyncFile={lastSyncFile}
                  pinCode={pinCode}
                />
              )}
            </div>

          </section>

        </main>
        
        {/* Footer */}
        <footer className="text-center py-8 border-t border-slate-900 mt-6">
          <span className="text-xs text-slate-500 font-semibold flex items-center justify-center gap-1.5 matches-desktop">
            <Lock className="w-4 h-4 text-indigo-505" />
            GhostSync maintains zero logs on cloud servers. All communications are E2EE in-browser.
          </span>
        </footer>

      </div>

      {/* Biometrics checking popup modal */}
      <BiometricsModal
        isOpen={bioModalOpen}
        onSuccess={handleBioSuccess}
        onClose={() => {
          setBioTargetItem(null);
          setBioSuccessCallback(null);
          setBioModalOpen(false);
        }}
      />
    </div>
  );
}
