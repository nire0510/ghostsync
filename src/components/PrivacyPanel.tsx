/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Eye, EyeOff, ShieldAlert, Server, Smartphone, Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import { ClipboardItem, SharedFile } from '../types';

interface PrivacyPanelProps {
  lastSyncItem: ClipboardItem | null;
  lastSyncFile: SharedFile | null;
  pinCode: string;
}

export default function PrivacyPanel({ lastSyncItem, lastSyncFile, pinCode }: PrivacyPanelProps) {
  const [ticker, setTicker] = useState<string>('');

  // Periodically flash cipher tickers to simulate encryption operations
  useEffect(() => {
    const interval = setInterval(() => {
      if (lastSyncItem?.encryptedText?.ciphertext) {
        // Flash parts of the actual ciphertext or random noise
        const text = lastSyncItem.encryptedText.ciphertext;
        const slice = text.substring(0, 16) + '...' + text.substring(text.length - 8);
        setTicker(slice);
      } else if (lastSyncFile?.encryptedName?.ciphertext) {
        const text = lastSyncFile.encryptedName.ciphertext;
        const slice = text.substring(0, 16) + '...' + text.substring(text.length - 8);
        setTicker(slice);
      } else {
        setTicker('WAITING_FOR_TRAFFIC...');
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [lastSyncItem, lastSyncFile]);

  return (
    <div id="privacy-inspector-panel" className="bg-slate-900 text-slate-100 rounded-xl border border-slate-800 p-5 flex flex-col gap-4 shadow-lg shadow-indigo-950/20">
      <div className="flex items-center justify-between border-b border-slate-800 pb-3">
        <h3 className="text-sm font-semibold text-indigo-400 tracking-tight flex items-center gap-1.5 font-mono uppercase">
          <Lock className="w-4 h-4 text-indigo-400" id="lock-badge-icon" />
          E2E Privacy Tunnel Audit
        </h3>
        <span className="text-[9px] bg-indigo-500/10 text-indigo-300 font-bold px-2 py-0.5 rounded font-mono border border-indigo-500/20 uppercase">
          Zero-Knowledge Active
        </span>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed font-sans">
        Although this applet runs in a cloud space, **your data is encrypted in your browser before transport**. 
        The server acts purely as a passive E2E relay and cannot read any packets.
      </p>

      {/* Diagnostic architecture row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch mt-2 text-xs">
        {/* Step 1: On-Device plaintext */}
        <div className="bg-slate-950 border border-slate-800/80 rounded-lg p-3 flex flex-col gap-1.5 focus-within:border-indigo-500 transition-all">
          <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase text-[9px] tracking-wider leading-3">
            <Smartphone className="w-3.5 h-3.5" /> Client (My Device)
          </div>
          <span className="text-[10px] text-zinc-400 leading-tight">State: Plaintext Decrypted</span>
          <div className="h-1 bg-emerald-500 rounded-full w-3/4 my-1" />
          <p className="font-mono text-[10.5px] text-slate-200 mt-1 lines-clamp-3 select-all bg-slate-900 p-1.5 rounded border border-slate-800 break-words max-h-[80px] overflow-hidden">
            {lastSyncItem ? 'Item text input received' : lastSyncFile ? `File dropped: Ready` : 'No clipboard synced'}
          </p>
        </div>

        {/* Step 2: Transit payload */}
        <div className="bg-slate-950 border border-indigo-950 rounded-lg p-3 flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 text-indigo-400 font-bold uppercase text-[9px] tracking-wider leading-3">
            <Server className="w-3.5 h-3.5 fill-indigo-950/40" /> Server Transit (Relay)
          </div>
          <span className="text-[10px] text-zinc-400 leading-tight">State: AES-GCM Ciphertext</span>
          <div className="h-1 bg-indigo-500 rounded-full w-full my-1 animate-pulse" />
          <div className="font-mono text-[9px] text-indigo-300 select-all p-1.5 bg-slate-900 rounded border border-indigo-950/60 break-all h-[52px] overflow-y-auto leading-normal">
            {lastSyncItem?.encryptedText ? (
              <>
                <div className="text-[8px] text-indigo-400/70 font-semibold flex items-center justify-between mb-0.5 border-b border-indigo-950 pb-0.5">
                  <span>IV: {lastSyncItem.encryptedText.iv.substring(0, 10)}...</span>
                  <span className="text-rose-400">CIPHERTEXT</span>
                </div>
                {lastSyncItem.encryptedText.ciphertext}
              </>
            ) : lastSyncFile?.encryptedData ? (
              <>
                <div className="text-[8px] text-indigo-400/70 font-semibold flex items-center justify-between mb-0.5 border-b border-indigo-950 pb-0.5">
                  <span>SIZE: {lastSyncFile.fileSize} B</span>
                  <span className="text-rose-400">FILE_CIPHER</span>
                </div>
                {lastSyncFile.encryptedData.ciphertext.substring(0, 50)}...
              </>
            ) : (
              'WAITING_FOR_DATA_PACKETS...'
            )}
          </div>
        </div>

        {/* Step 3: Peer decrypted target */}
        <div className="bg-slate-950 border border-slate-800/80 rounded-lg p-3 flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 text-slate-400 font-bold uppercase text-[9px] tracking-wider leading-3">
            <Smartphone className="w-3.5 h-3.5" /> Peer (Target Device)
          </div>
          <span className="text-[10px] text-zinc-400 leading-tight">Requirements: PIN {pinCode} Key</span>
          <div className="h-1 bg-emerald-500 rounded-full w-3/4 my-1" />
          <p className="font-mono text-[10.5px] text-emerald-400 mt-1 lines-clamp-3 bg-slate-900 p-1.5 rounded border border-slate-800 break-words max-h-[80px] overflow-hidden flex items-center gap-1">
            <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
            Decrypted client-side on pair
          </p>
        </div>
      </div>

      {/* Server log audit */}
      <div className="bg-slate-950 rounded-lg border border-slate-800 p-3">
        <div className="flex items-center justify-between mb-1 text-[10px] text-slate-400 font-mono font-bold">
          <span>REAL-TIME AUDIT LOGS</span>
          <span className="text-indigo-400 border border-indigo-950 bg-indigo-950/10 px-1 py-0.2 rounded text-[8px] uppercase">
            Active Hook
          </span>
        </div>
        <div className="font-mono text-[10.5px] text-slate-400 flex flex-col gap-0.5 max-h-[90px] overflow-y-auto leading-tight">
          <div className="flex items-center gap-1.5">
            <span className="text-indigo-500 select-none">[SECURE]</span>
            <span>Cryptographic pre-shared key created from Pairing PIN "{pinCode}"</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-indigo-500 select-none">[SECURE]</span>
            <span>Web Crypto subsystem initializes GCM context (256-bit AES)</span>
          </div>
          {lastSyncItem && (
            <div className="flex items-center gap-1.5 border-t border-slate-900 pt-0.5 mt-0.5 text-emerald-400">
              <span className="text-emerald-500 select-none">[TRANSIT]</span>
              <span>Clipboard synced. Encrypted text parsed. ID: {lastSyncItem.id.substring(0, 5)}</span>
            </div>
          )}
          {lastSyncFile && (
            <div className="flex items-center gap-1.5 border-t border-slate-900 pt-0.5 mt-0.5 text-emerald-400">
              <span className="text-emerald-500 select-none">[TRANSIT]</span>
              <span>Quick-Drop relayed. Encrypted file size ({lastSyncFile.fileSize} B) bypassed raw server inspect.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
