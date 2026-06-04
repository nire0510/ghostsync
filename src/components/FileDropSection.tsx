/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { UploadCloud, File, Image, Film, FileText, Download, Trash2, ShieldCheck, Check, AlertCircle } from 'lucide-react';
import { SharedFile, Peer } from '../types';

interface FileDropSectionProps {
  filesList: SharedFile[];
  onUploadFile: (file: File) => void;
  onDeleteFile: (fileId: string) => void;
  onDownloadFile: (file: SharedFile, onCompleted: (blob: Blob, name: string) => void) => void;
  peers: Peer[];
  roomId: string;
}

export default function FileDropSection({
  filesList,
  onUploadFile,
  onDeleteFile,
  onDownloadFile,
  peers,
  roomId
}: FileDropSectionProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [decryptedFilenames, setDecryptedFilenames] = useState<{ [id: string]: string }>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      // Limit file size to 15MB to prevent memory bloat in transit
      if (file.size > 15 * 1024 * 1024) {
        alert("File too large. GhostSync Web Quick-Drop is optimized for secure files and documents under 15MB.");
        return;
      }
      onUploadFile(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 15 * 1024 * 1024) {
        alert("File too large. GhostSync Web Quick-Drop is optimized for secure files and documents under 15MB.");
        return;
      }
      onUploadFile(file);
    }
  };

  const handleTriggerBrowse = () => {
    fileInputRef.current?.click();
  };

  // Convert bytes size to human readable
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) return <Image className="w-5 h-5 text-emerald-450" />;
    if (fileType.startsWith('video/')) return <Film className="w-5 h-5 text-rose-450" />;
    if (fileType.includes('pdf') || fileType.includes('document')) return <FileText className="w-5 h-5 text-indigo-400" />;
    return <File className="w-5 h-5 text-slate-450" />;
  };

  const handleDownloadTrigger = (file: SharedFile) => {
    setDownloadingId(file.id);
    onDownloadFile(file, (blob, decryptedName) => {
      setDownloadingId(null);
      // Cache decrypted name to avoid re-decrypt loops
      setDecryptedFilenames(prev => ({ ...prev, [file.id]: decryptedName }));

      // Create object URL and download
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = decryptedName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  };

  return (
    <div id="quick-drop-panel" className="bg-[#0B0F19]/65 rounded-3xl border border-slate-800/80 p-6 flex flex-col gap-5 shadow-xs text-slate-100">
      <h3 className="text-sm font-display font-bold text-slate-200 tracking-tight flex items-center gap-2">
        <UploadCloud className="w-4.5 h-4.5 text-slate-400" />
        Pre-Encrypted Quick-Drop File Bridge
      </h3>

      {/* Alone Channel Warning Notification block */}
      {peers.length === 0 && (
        <div className="bg-amber-950/20 border border-amber-900/40 rounded-2xl p-4 flex gap-3 text-xs leading-relaxed text-amber-300">
          <AlertCircle className="w-4.5 h-4.5 text-amber-500 shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-bold font-display">No other devices linked to PIN {roomId}</span>
            <p className="text-amber-400/85 font-medium text-[11px]">
              You are currently alone in this room. Sync drops will only store client-side. Open this app's pairing link or enter PIN <span className="font-bold text-amber-300 bg-amber-950/65 px-1 rounded font-mono">{roomId}</span> on your phone/other device to pair!
            </p>
          </div>
        </div>
      )}

      {/* Upload Drag Target */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={handleTriggerBrowse}
        className={`border-2 border-dashed rounded-3xl py-8 px-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 ${
          isDragging
            ? 'border-indigo-500 bg-indigo-950/30 text-indigo-300 scale-98 shadow-inner'
            : 'border-slate-800 bg-[#050711]/50 hover:border-indigo-550/40 hover:bg-[#080B16] text-slate-505 hover:text-indigo-405'
        }`}
      >
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileSelect}
          className="hidden"
        />
        <div className={`p-4 rounded-2xl mb-3 transition-colors ${isDragging ? 'bg-indigo-950 border border-indigo-855 text-indigo-400' : 'bg-slate-900 border border-slate-800 text-slate-405'}`}>
          <UploadCloud className="w-8 h-8 stroke-[1.5] animate-float text-slate-300" />
        </div>
        <span className="text-xs font-bold text-slate-300 font-display">Drag & Drop secure files here</span>
        <span className="text-[10px] text-slate-500 mt-1 font-semibold">or tap anywhere to browse files (Max 15MB)</span>
      </div>

      {/* File Dropped List */}
      <div className="flex flex-col gap-3 max-h-[250px] overflow-y-auto pr-1">
        <div className="flex items-center justify-between border-b border-slate-800/10 pb-1">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Shared Files List</span>
          <span className="text-[9px] bg-amber-950/40 text-amber-400 border border-amber-900/50 flex items-center gap-1.5 font-bold px-2.5 py-1 rounded-full">
            <AlertCircle className="w-3 h-3 text-amber-450" /> Transient Memory
          </span>
        </div>

        {filesList.length === 0 ? (
          <div className="bg-[#050711]/40 border border-dashed border-slate-800 rounded-2xl py-8 text-center text-slate-500">
            <span className="text-[10.5px] font-medium text-slate-505">No active files shared in this Pairing session yet.</span>
          </div>
        ) : (
          filesList.map((file) => {
            const isDownloaded = decryptedFilenames[file.id] !== undefined;
            const displayName = isDownloaded ? decryptedFilenames[file.id] : `🔒 Encrypted [ID: ${file.id.substring(0, 5)}]`;

            return (
              <div
                key={file.id}
                id={`file-item-${file.id}`}
                className="flex items-center justify-between p-3.5 bg-[#050711]/40 rounded-2xl border border-slate-805 hover:border-indigo-900 hover:shadow-2xs transition-all duration-205"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 bg-slate-900 rounded-xl border border-slate-800/80 flex items-center justify-center shrink-0 animate-float">
                    {getFileIcon(file.fileType)}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-slate-200 leading-snug truncate pr-2" title={displayName}>{displayName}</span>
                    <span className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5 font-semibold">
                      <span>{formatBytes(file.fileSize)}</span>
                      <span>•</span>
                      <span className="truncate">By {file.senderName}</span>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleDownloadTrigger(file)}
                    disabled={downloadingId === file.id}
                    className={`px-3 py-1.5 rounded-full border flex items-center gap-1 text-[10px] font-bold transition-all active:scale-95 cursor-pointer ${
                      isDownloaded
                        ? 'bg-emerald-950 text-emerald-400 border border-emerald-900/60'
                        : 'bg-indigo-950/40 border border-indigo-900/30 text-indigo-305 shadow-2xs hover:bg-indigo-950/80'
                    }`}
                  >
                    {isDownloaded ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Download className={`w-3.5 h-3.5 ${downloadingId === file.id ? 'animate-bounce' : ''}`} />
                        {downloadingId === file.id ? 'Decrypting...' : 'Decrypt & Save'}
                      </>
                    )}
                  </button>

                  <button
                    onClick={() => onDeleteFile(file.id)}
                    id={`delete-file-${file.id}`}
                    className="p-1.5 text-slate-500 hover:text-rose-400 rounded-xl hover:bg-rose-950/30 transition-colors cursor-pointer"
                    title="Delete shared item"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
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
