/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { EncryptedPayload } from '../types';

async function getCryptoKey(pin: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const pinData = encoder.encode(`GhostSyncSalt-${pin}`);
  const hash = await window.crypto.subtle.digest('SHA-256', pinData);
  return window.crypto.subtle.importKey(
    'raw',
    hash,
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
}

// Convert a binary ArrayBuffer to a Base64 string safely
function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// Convert a Base64 string to a binary Uint8Array representation
function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export async function encryptText(text: string, pin: string): Promise<EncryptedPayload> {
  try {
    const key = await getCryptoKey(pin);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoder = new TextEncoder();
    const encoded = encoder.encode(text);
    
    const encrypted = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      encoded
    );
    
    return {
      ciphertext: arrayBufferToBase64(encrypted),
      iv: arrayBufferToBase64(iv.buffer)
    };
  } catch (error) {
    console.error('Text encryption failed', error);
    throw error;
  }
}

export async function decryptText(encrypted: EncryptedPayload, pin: string): Promise<string> {
  if (!encrypted || !encrypted.ciphertext || !encrypted.iv) {
    return '';
  }
  try {
    const key = await getCryptoKey(pin);
    const ivBytes = base64ToUint8Array(encrypted.iv);
    const cipherBytes = base64ToUint8Array(encrypted.ciphertext);
    
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      key,
      cipherBytes
    );
    
    const decoder = new TextDecoder();
    return decoder.decode(decrypted);
  } catch (error) {
    console.warn('Decryption failed. Pairing code might have changed or data is corrupted.');
    return '[Decryption Failed: Key Mismatch. Adjust Pairing Pin]';
  }
}

export async function encryptFile(data: ArrayBuffer, pin: string): Promise<EncryptedPayload> {
  try {
    const key = await getCryptoKey(pin);
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    
    const encrypted = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      data
    );
    
    return {
      ciphertext: arrayBufferToBase64(encrypted),
      iv: arrayBufferToBase64(iv.buffer)
    };
  } catch (error) {
    console.error('File encryption failed', error);
    throw error;
  }
}

export async function decryptFileToBlob(encrypted: EncryptedPayload, pin: string, fileType: string): Promise<Blob> {
  try {
    const key = await getCryptoKey(pin);
    const ivBytes = base64ToUint8Array(encrypted.iv);
    const cipherBytes = base64ToUint8Array(encrypted.ciphertext);
    
    const decrypted = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes },
      key,
      cipherBytes
    );
    
    return new Blob([decrypted], { type: fileType });
  } catch (error) {
    console.error('File decryption failed', error);
    throw new Error('Could not decrypt file. Please make sure both devices use the exact same Pairing PIN.');
  }
}
