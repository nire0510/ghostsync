/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type DeviceType = 'desktop' | 'mobile' | 'tablet' | 'unknown';

export interface Peer {
  id: string;
  name: string;
  deviceType: DeviceType;
  lastSeen: number;
}

export interface EncryptedPayload {
  ciphertext: string;
  iv: string;
}

export interface ClipboardItem {
  id: string;
  encryptedText: EncryptedPayload;
  timestamp: number;
  senderId: string;
  senderName: string;
  isSensitive: boolean;
}

export interface SharedFile {
  id: string;
  encryptedName: EncryptedPayload;
  encryptedData: EncryptedPayload;
  fileType: string;
  fileSize: number;
  timestamp: number;
  senderId: string;
  senderName: string;
}

export interface SyncMessage {
  type: 'hello' | 'init' | 'peer_joined' | 'peer_left' | 'clipboard_sync' | 'file_sync' | 'clipboard_clear' | 'file_delete' | 'ping' | 'pong';
  roomId: string;
  senderId: string;
  senderName?: string;
  deviceType?: DeviceType;
  peers?: Peer[];
  clipboard?: ClipboardItem[];
  files?: SharedFile[];
  item?: ClipboardItem;
  file?: SharedFile;
  targetItemId?: string;
  targetFileId?: string;
}
