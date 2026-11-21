import React, { useState, useRef } from 'react';
import { Camera, X, Upload, Check, RefreshCw, User, Image as ImageIcon } from 'lucide-react';
import { Staff } from '../../types';
import { createInitialsAvatar } from '../../data';

interface ProfilePictureUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  staffMember: Staff;
  onSaveProfilePicture: (updatedStaff: Staff) => void;
}

/**
 * Helper to compress and resize images into lightweight JPEG Data URLs
 * Prevents localStorage size bloat while keeping high display quality
 */
export function compressImageToDataURL(
  file: File, 
  maxWidth = 400, 
  maxHeight = 400, 
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.onerror = () => reject(new Error('Failed to load image file'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function ProfilePictureUploadModal({
  isOpen,
  onClose,
  staffMember,
  onSaveProfilePicture
}: ProfilePictureUploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewAvatar, setPreviewAvatar] = useState<string>(staffMember.avatar || '');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  // Sync preview when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setPreviewAvatar(staffMember.avatar || '');
      setErrorMsg(null);
      setIsSuccess(false);
    }
  }, [isOpen, staffMember]);

  if (!isOpen) return null;

  const handleFileSelect = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a valid image file (JPEG, PNG, WEBP).');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      setErrorMsg('Image size must be less than 15MB.');
      return;
    }

    try {
      setIsProcessing(true);
      setErrorMsg(null);
      const dataUrl = await compressImageToDataURL(file, 400, 400, 0.85);
      setPreviewAvatar(dataUrl);
    } catch (err) {
      setErrorMsg('Error processing image. Please try another file.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files[0]) {
      handleFileSelect(files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleResetToInitials = () => {
    const bgHex = staffMember.location === 'Boisar' ? '3B82F6' : staffMember.location === 'Virar' ? '6366F1' : staffMember.location === 'Palghar' ? 'F59E0B' : '00AFD1';
    const initialsAvatar = createInitialsAvatar(staffMember.name, bgHex);
    setPreviewAvatar(initialsAvatar);
    setErrorMsg(null);
  };

  const handleSave = () => {
    const updated: Staff = {
      ...staffMember,
      avatar: previewAvatar
    };
    onSaveProfilePicture(updated);
    setIsSuccess(true);
    setTimeout(() => {
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden space-y-0 font-sans">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#00AFD1]/10 text-[#00AFD1]">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">Upload Profile Picture</h3>
              <p className="text-xs text-slate-500 font-medium">Update photo for {staffMember.name}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content Body */}
        <div className="p-6 space-y-6">
          
          {/* Avatar Preview Section */}
          <div className="flex flex-col items-center justify-center space-y-3">
            <div className="relative group">
              <img
                src={previewAvatar || staffMember.avatar}
                alt={staffMember.name}
                className="w-28 h-28 rounded-3xl object-cover object-top border-4 border-white dark:border-slate-800 shadow-lg ring-4 ring-[#00AFD1]/20 transition-all group-hover:scale-105"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute -bottom-2 -right-2 p-2.5 rounded-2xl bg-[#00AFD1] hover:bg-[#00AFD1]/90 text-white shadow-md transition-transform hover:scale-110 cursor-pointer"
                title="Choose new photo"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
              {staffMember.name} ({staffMember.designation})
            </span>
          </div>

          {/* Drag and Drop Zone */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-5 text-center cursor-pointer transition-all ${
              isDragging
                ? 'border-[#00AFD1] bg-[#00AFD1]/5 scale-[0.99]'
                : 'border-slate-200 dark:border-slate-700 hover:border-[#00AFD1] hover:bg-slate-50 dark:hover:bg-slate-800/50'
            }`}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleInputChange}
              accept="image/png, image/jpeg, image/webp"
              className="hidden"
            />

            <div className="flex flex-col items-center space-y-2">
              <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                <Upload className="w-6 h-6 text-[#00AFD1]" />
              </div>
              <div>
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Click to select photo <span className="text-slate-400 font-normal">or drag & drop here</span>
                </p>
                <p className="text-[10px] text-slate-400 font-medium mt-0.5">
                  Supports PNG, JPG, WEBP (Max 15MB • Auto compressed)
                </p>
              </div>
            </div>
          </div>

          {/* Error feedback */}
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold text-center">
              {errorMsg}
            </div>
          )}

          {/* Quick Option: Reset to Initials Avatar */}
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium pt-1">
            <span>Prefer text initials avatar?</span>
            <button
              type="button"
              onClick={handleResetToInitials}
              className="text-[#00AFD1] hover:underline font-bold flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Use Initials Avatar
            </button>
          </div>

        </div>

        {/* Modal Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50/80 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={isProcessing}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs text-white flex items-center gap-1.5 transition-all shadow-md cursor-pointer ${
              isSuccess 
                ? 'bg-emerald-600' 
                : 'bg-[#00AFD1] hover:bg-[#00AFD1]/90 active:scale-95'
            }`}
          >
            {isSuccess ? (
              <>
                <Check className="w-4 h-4" /> Saved Successfully!
              </>
            ) : isProcessing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" /> Processing...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" /> Save Profile Picture
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}
