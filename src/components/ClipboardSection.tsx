/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Clipboard, Shield, Send, Trash2, EyeOff, Eye, Sparkles, Check, Lock, Unlock, AlertCircle } from 'lucide-react';
import { ClipboardItem, Peer } from '../types';

interface ClipboardSectionProps {
  clipboardList: ClipboardItem[];
  onSyncText: (text: string, isSensitive: boolean) => void;
  onClearClipboard: () => void;
  onUnlockSensitive: (item: ClipboardItem, onUnlocked: (text: string) => void) => void;
  peers: Peer[];
  roomId: string;
}

export default function ClipboardSection({
  clipboardList,
  onSyncText,
  onClearClipboard,
  onUnlockSensitive,
  peers,
  roomId
}: ClipboardSectionProps) {
  const [inputText, setInputText] = useState('');
  const [isSensitive, setIsSensitive] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [unlockedItems, setUnlockedItems] = useState<{ [id: string]: string }>({});

  const handleSend = () => {
    if (!inputText.trim()) return;
    onSyncText(inputText, isSensitive);
    setInputText('');
    setIsSensitive(false);
  };

  const handleCopyToSystem = async (item: ClipboardItem) => {
    let textToCopy = '';
    
    // Check if sensitive and already unlocked
    if (item.isSensitive && !unlockedItems[item.id]) {
      // Trigger biometric check
      onUnlockSensitive(item, (decryptedText) => {
        setUnlockedItems(prev => ({ ...prev, [item.id]: decryptedText }));
        performCopy(item.id, decryptedText);
      });
      return;
    } else {
      textToCopy = item.isSensitive ? unlockedItems[item.id] : (item as any).decryptedText || '';
      performCopy(item.id, textToCopy);
    }
  };

  const performCopy = (itemId: string, text: string) => {
    if (!text) return;
    try {
      navigator.clipboard.writeText(text)
        .then(() => {
          setCopiedId(itemId);
          setTimeout(() => setCopiedId(null), 2000);
        })
        .catch(() => {
          // Fallback if writing clipboard is blocked inside sandboxed iframe
          const activeEl = document.activeElement;
          const textArea = document.createElement("textarea");
          textArea.value = text;
          textArea.style.position = "fixed"; 
          textArea.style.left = "-9999px";
          document.body.appendChild(textArea);
          textArea.focus();
          textArea.select();
          try {
            document.execCommand('copy');
            setCopiedId(itemId);
            setTimeout(() => setCopiedId(null), 2000);
          } catch (err) {
            console.error('Copy fallback failed', err);
          }
          document.body.removeChild(textArea);
          if (activeEl instanceof HTMLElement) activeEl.focus();
        });
    } catch (e) {
      console.error(e);
    }
  };

  const handleRevealSensitive = (item: ClipboardItem) => {
    onUnlockSensitive(item, (decryptedText) => {
      setUnlockedItems(prev => ({ ...prev, [item.id]: decryptedText }));
    });
  };

  return (
    <div id="clipboard-syncer-panel" className="bg-[#0B0F19]/65 rounded-3xl border border-slate-800/80 p-6 flex flex-col gap-5 shadow-xs text-slate-100">
      {/* Clip title */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-display font-bold text-slate-200 tracking-tight flex items-center gap-2">
          <Clipboard className="w-4.5 h-4.5 text-slate-400" />
          Secure Clipboard Bridge
        </h3>
        {clipboardList.length > 0 && (
          <button
            onClick={onClearClipboard}
            id="clear-all-clipboard-btn"
            className="text-[10px] font-bold text-rose-450 hover:text-rose-350 bg-rose-950/40 border border-rose-900/45 hover:bg-rose-950/60 px-3 py-1.5 rounded-full transition-all active:scale-95 cursor-pointer"
          >
            Clear Channel
          </button>
        )}
      </div>

      {/* Alone Channel Warning Notification block */}
      {peers.length === 0 && (
        <div className="bg-amber-950/20 border border-amber-900/40 rounded-2xl p-4 flex gap-3 text-xs leading-relaxed text-amber-300">
          <AlertCircle className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-bold font-display">No other devices linked to PIN {roomId}</span>
            <p className="text-amber-400/85 font-medium text-[11px]">
              You are currently alone in this room. Sync paste items will only store client-side. Open this app's pairing link or enter PIN <span className="font-bold text-amber-300 bg-amber-950/65 px-1 rounded font-mono">{roomId}</span> on your phone/other device to pair!
            </p>
          </div>
        </div>
      )}

      {/* Synchronized input area */}
      <div className="flex flex-col gap-3">
        <textarea
          rows={3}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Paste or type clipboard text/URLs to instantly sync with your other paired devices..."
          className="w-full text-xs p-4 bg-[#050711] border border-slate-800 rounded-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 focus:bg-[#080B16] text-slate-100 transition-all font-sans resize-none font-medium leading-relaxed placeholder-slate-600"
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Biometrics protection control */}
          <button
            onClick={() => setIsSensitive(!isSensitive)}
            id="toggle-sensitive-badge"
            className={`flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-bold transition-all active:scale-95 self-start cursor-pointer ${
              isSensitive
                ? 'bg-indigo-950/50 text-indigo-300 border-indigo-900 shadow-2xs'
                : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
            }`}
          >
            <Shield className={`w-4 h-4 ${isSensitive ? 'fill-indigo-950/70 text-indigo-400' : 'text-slate-500'}`} />
            {isSensitive ? 'Biometrics Locked' : 'Secure with Biometrics'}
          </button>

          <button
            onClick={handleSend}
            disabled={!inputText.trim()}
            id="sync-clipboard-text-btn"
            className="flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-indigo-650 hover:bg-indigo-700 disabled:bg-[#050711] disabled:border disabled:border-slate-800/60 disabled:text-slate-600 disabled:cursor-not-allowed rounded-full shadow-2p hover:shadow-1p transition-all active:scale-95 cursor-pointer"
          >
            Sync to Room
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Sync history items */}
      <div className="flex flex-col gap-3 max-h-[350px] overflow-y-auto pr-1">
        {clipboardList.length === 0 ? (
          <div className="bg-[#050711]/40 border border-dashed border-slate-800 rounded-2xl py-10 px-4 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-center text-slate-500">
              <Clipboard className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-300 font-display">Your synced clipboard is empty</p>
              <p className="text-[10px] text-slate-500 max-w-xs mt-1.5 leading-relaxed font-semibold">Copy text on your computer, paste in here, or link a phone to start seamless secure synchronization.</p>
            </div>
          </div>
        ) : (
          clipboardList.map((item) => {
            const isItemSensitive = item.isSensitive;
            const isUnlocked = unlockedItems[item.id] !== undefined;
            const textToDisplay = isItemSensitive
              ? isUnlocked
                ? unlockedItems[item.id]
                : '••••••••••••••••••••••••••••••••'
              : (item as any).decryptedText || '';

            return (
              <div
                key={item.id}
                id={`clip-item-${item.id}`}
                className={`relative flex flex-col p-4 rounded-2xl border transition-all duration-200 ${
                  isItemSensitive && !isUnlocked
                    ? 'border-indigo-950 bg-indigo-955/20 hover:bg-indigo-955/30'
                    : 'border-slate-800/80 bg-[#050711]/40 hover:border-indigo-900 hover:shadow-2xs'
                }`}
              >
                {/* Meta details */}
                <div id="clip-meta" className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-800/50">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-slate-300">{item.senderName}</span>
                    <span className="text-[10px] text-slate-500 font-medium font-mono">
                      {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* E2EE glowing badge */}
                    <span className="text-[9px] bg-slate-950 border border-slate-800 text-slate-400 font-bold px-2 py-0.5 rounded-full flex items-center gap-1 font-mono uppercase">
                      <Shield className="w-3 h-3 text-indigo-400 fill-indigo-950/60" />
                      E2EE
                    </span>
                  </div>
                </div>

                {/* Main Text content */}
                <div className="relative">
                  <pre className={`text-xs font-sans text-slate-300 break-words whitespace-pre-wrap select-all font-semibold leading-relaxed ${
                    isItemSensitive && !isUnlocked ? 'filter blur-[4.5px] select-none pointer-events-none' : ''
                  }`}>
                    {textToDisplay}
                  </pre>

                  {/* Mask Overlay button for sensitive clip */}
                  {isItemSensitive && !isUnlocked && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <button
                        onClick={() => handleRevealSensitive(item)}
                        id="reveal-sensitive-btn"
                        className="py-1.5 px-4 bg-indigo-650 hover:bg-indigo-700 text-white rounded-full text-[10px] font-bold flex items-center gap-1.5 shadow-xs transition-all active:scale-95 cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Unlock Hidden Clipboard
                      </button>
                    </div>
                  )}
                </div>

                {/* Operations segment */}
                <div className="flex items-center justify-end mt-3 pt-1.5 border-t border-dashed border-slate-800/60 gap-2">
                  {isItemSensitive && isUnlocked && (
                    <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1 mr-auto">
                      <Unlock className="w-3 h-3" />
                      Biometric Unmasked
                    </span>
                  )}
                  
                  <button
                    onClick={() => handleCopyToSystem(item)}
                    id="copy-to-clipboard-btn"
                    className={`text-[10.5px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1 transition-all active:scale-95 cursor-pointer ${
                      copiedId === item.id
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-900/60'
                        : 'bg-indigo-950/40 hover:bg-indigo-950/80 text-indigo-305 border border-indigo-900/30'
                    }`}
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="w-3 h-3" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Clipboard className="w-3 h-3" />
                        Copy text
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
