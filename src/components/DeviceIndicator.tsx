/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Laptop, Smartphone, Tablet, Radio, Edit2, Check, Wifi, AlertCircle } from 'lucide-react';
import { Peer, DeviceType } from '../types';

interface DeviceIndicatorProps {
  currentPeerId: string;
  peerName: string;
  setPeerName: (name: string) => void;
  deviceType: DeviceType;
  setDeviceType: (type: DeviceType) => void;
  peers: Peer[];
  connectionStatus: 'connected' | 'disconnected' | 'connecting';
  roomId: string;
  onUpdatePeerDetails: () => void;
}

export default function DeviceIndicator({
  currentPeerId,
  peerName,
  setPeerName,
  deviceType,
  setDeviceType,
  peers,
  connectionStatus,
  roomId,
  onUpdatePeerDetails
}: DeviceIndicatorProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [tempName, setTempName] = useState(peerName);

  const handleSave = () => {
    if (tempName.trim()) {
      setPeerName(tempName);
      setIsEditing(false);
      onUpdatePeerDetails();
    }
  };

  const selectDevice = (type: DeviceType) => {
    setDeviceType(type);
    // Automatically trigger peer state broadcast
    setTimeout(() => {
      onUpdatePeerDetails();
    }, 100);
  };

  const getDeviceIcon = (type: DeviceType, className = "w-4 h-4") => {
    switch (type) {
      case 'desktop': return <Laptop className={className} />;
      case 'mobile': return <Smartphone className={className} />;
      case 'tablet': return <Tablet className={className} />;
      default: return <Radio className={className} />;
    }
  };

  return (
    <div id="device-identity-card" className="bg-[#0B0F19]/65 rounded-3xl border border-slate-800/80 p-6 flex flex-col gap-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-display font-bold text-slate-200 tracking-tight flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              connectionStatus === 'connected' ? 'bg-emerald-400' : connectionStatus === 'connecting' ? 'bg-amber-400' : 'bg-rose-400'
            }`}></span>
            <span className={`relative inline-flex rounded-full h-2 w-2 ${
              connectionStatus === 'connected' ? 'bg-emerald-500' : connectionStatus === 'connecting' ? 'bg-amber-500' : 'bg-rose-500'
            }`}></span>
          </span>
          Active Device Node
        </h3>
        <span className={`text-[10px] font-bold tracking-wide uppercase px-3 py-1 rounded-full flex items-center gap-1.5 transition-all ${
          connectionStatus === 'connected' 
            ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/50' 
            : connectionStatus === 'connecting'
            ? 'bg-amber-950/40 text-amber-400 border border-amber-900/50'
            : 'bg-rose-950/40 text-rose-450 border border-rose-900/50'
        }`}>
          {connectionStatus}
        </span>
      </div>

      {/* Identity Configuration Card */}
      <div className="bg-[#050711]/45 rounded-2xl p-4 border border-slate-800/65 shadow-2xs flex flex-col gap-3.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-slate-500 font-bold uppercase tracking-wider">My Device Identity</span>
          <span className="text-[10px] bg-slate-905 text-slate-400 border border-slate-800 font-mono px-2 py-0.5 rounded-full font-semibold">
            ID: {currentPeerId.substring(0, 5)}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#080B16] rounded-xl p-2.5 border border-slate-800/40">
          <div className="flex-1 min-w-0">
            {isEditing ? (
              <div className="flex gap-1.5 items-center">
                <input
                  type="text"
                  value={tempName}
                  onChange={(e) => setTempName(e.target.value)}
                  maxLength={24}
                  className="w-full bg-[#050711] text-xs px-3 py-2 border border-slate-800 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-semibold text-slate-200"
                  onKeyDown={(e) => e.key === 'Enter' && handleSave()}
                  autoFocus
                />
                <button
                  onClick={handleSave}
                  id="save-identity-name-btn"
                  className="p-2 bg-indigo-650 text-white rounded-lg hover:bg-indigo-700 transition active:scale-95 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 group px-1">
                <span className="text-xs font-bold text-slate-200 tracking-tight truncate">{peerName}</span>
                <button
                  onClick={() => {
                    setTempName(peerName);
                    setIsEditing(true);
                  }}
                  id="edit-peer-name-btn"
                  className="p-1 text-slate-500 hover:text-indigo-400 transition hover:bg-slate-800 rounded-md"
                  title="Edit device name"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Device Type Segmented Buttons M3 style */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800/80 self-start sm:self-auto">
            {(['desktop', 'tablet', 'mobile'] as DeviceType[]).map((type) => (
              <button
                key={type}
                onClick={() => selectDevice(type)}
                title={`Set type as ${type}`}
                className={`p-1.5 rounded-lg transition-all active:scale-95 cursor-pointer ${
                  deviceType === type 
                    ? 'bg-indigo-650 text-white shadow-xs scale-102' 
                    : 'text-slate-500 hover:text-slate-200 hover:bg-slate-900'
                }`}
              >
                {getDeviceIcon(type, "w-4 h-4")}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Synchronized Peers Matrix */}
      <div className="flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Sync Partners Linked</span>
          <span className="text-[11px] bg-indigo-950/60 text-indigo-300 font-bold px-2 py-0.5 rounded-full font-mono border   border-indigo-900/40">
            Key: {roomId}
          </span>
        </div>

        {peers.length === 0 ? (
          <div className="bg-[#050711]/40 border border-dashed border-slate-800 rounded-2xl py-6 px-4 text-center shadow-3xs">
            <div className="mx-auto w-8 h-8 rounded-full bg-slate-900 border border-slate-800 flex items-center justify-center mb-2">
              <Wifi className="w-4 h-4 text-slate-600 animate-pulse" />
            </div>
            <span className="text-[10px] text-slate-500 font-medium leading-relaxed block max-w-[200px] mx-auto">
              Ready! Enter PIN <span className="font-bold text-slate-400">{roomId}</span> on another device to start pairing.
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto">
            {peers.map((peer) => (
              <div
                key={peer.id}
                className="flex items-center justify-between p-3 rounded-2xl border border-slate-800 bg-[#050711]/60 hover:bg-[#070a16] transition-all shadow-3xs"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 shrink-0">
                    {getDeviceIcon(peer.deviceType, "w-4 h-4")}
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-slate-200 truncate leading-tight">{peer.name}</span>
                    <span className="text-[9px] text-slate-500 font-mono">ID: {peer.id.substring(0, 5)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden sm:inline-block text-[8px] tracking-wider text-emerald-400 font-bold bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-900/40 font-mono uppercase">
                    E2EE Active
                  </span>
                  <div className="relative flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
