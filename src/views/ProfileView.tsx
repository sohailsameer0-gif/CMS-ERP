import React, { useEffect, useState } from 'react';
import { useERP } from '../context/ERPContext';
import {
  User,
  Key,
  Shield,
  Mail,
  Camera,
  CheckCircle,
  Save,
  Lock,
  Eye,
  EyeOff,
  Link as LinkIcon,
  Loader2,
  Trash2,
} from 'lucide-react';
import { isHttpImageUrl, uploadPortraitImage } from '../services/imageUpload';

export const ProfileView: React.FC = () => {
  const { session, changePassword, updateProfile, addToast } = useERP();

  // Password state
  const [oldPassword, setOldPassword] = useState('');
  const [showOldPassword, setShowOldPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Profile details state
  const [displayName, setDisplayName] = useState(session?.displayName || '');
  const [photoDataUrl, setPhotoDataUrl] = useState(session?.photoDataUrl || '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoStatusMsg, setPhotoStatusMsg] = useState('');

  useEffect(() => {
    if (session) {
      setDisplayName(session.displayName || '');
      setPhotoDataUrl(session.photoDataUrl || '');
    }
  }, [session?.userId, session?.displayName, session?.photoDataUrl]);

  if (!session) {
    return (
      <div className="p-12 text-center text-slate-500">
        Please sign in to view your profile settings.
      </div>
    );
  }

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPassword || !newPassword) {
      addToast('Please enter both old and new passwords', 'error');
      return;
    }
    if (newPassword.length < 6) {
      addToast('New password must be at least 6 characters long', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      addToast('New passwords do not match', 'error');
      return;
    }

    try {
      changePassword(oldPassword, newPassword);
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      addToast(err?.message || 'Failed to change password', 'error');
    }
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      updateProfile({
        displayName: displayName.trim() || session.displayName,
        photoDataUrl: photoDataUrl.trim() || undefined,
      });
    } catch (err: any) {
      addToast(err?.message || 'Failed to update profile', 'error');
    }
  };

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingPhoto(true);
    setPhotoStatusMsg('');
    try {
      const result = await uploadPortraitImage({
        file,
        category: 'profiles',
        recordId: session.userId,
        collegeId: session.collegeId || 'platform',
      });
      setPhotoDataUrl(result.url);
      updateProfile({
        displayName: displayName.trim() || session.displayName,
        photoDataUrl: result.url,
      });
      setPhotoStatusMsg(
        result.storedAs === 'cloud_url'
          ? 'Uploaded to cloud storage and saved as compact URL.'
          : 'Compressed portrait saved to profile.'
      );
    } catch (err: any) {
      addToast(err?.message || 'Failed to upload profile photo', 'error');
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <User className="w-7 h-7 text-indigo-600" />
          My ERP Profile &amp; Security Credentials
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Upload your profile photo (stored as a lightweight URL), update your display name, and manage login credentials
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* User Card */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 flex flex-col items-center text-center space-y-4">
          <div className="relative">
            <div className="w-32 h-32 rounded-full overflow-hidden bg-indigo-50 border-4 border-indigo-100 flex items-center justify-center shadow-sm">
              {uploadingPhoto ? (
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
              ) : photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt={session.displayName}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <User className="w-16 h-16 text-indigo-400" />
              )}
            </div>
            <label
              className="absolute bottom-0 right-0 p-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full cursor-pointer shadow-md transition-colors"
              title="Upload Profile Photo"
            >
              <Camera className="w-4 h-4" />
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarFile}
                disabled={uploadingPhoto}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 flex-wrap justify-center">
            <label className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors">
              <Camera className="w-3.5 h-3.5" />
              <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/*"
                onChange={handleAvatarFile}
                disabled={uploadingPhoto}
                className="hidden"
              />
            </label>
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setPhotoDataUrl('');
                  setPhotoStatusMsg('');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold inline-flex items-center gap-1"
                title="Remove Photo"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove</span>
              </button>
            )}
          </div>

          {photoStatusMsg && (
            <p className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
              {photoStatusMsg}
            </p>
          )}

          <div>
            <h2 className="text-lg font-bold text-slate-800">{session.displayName}</h2>
            <p className="text-xs font-mono text-indigo-600">{session.email}</p>
          </div>

          <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 uppercase tracking-wider">
            {session.role.replace('_', ' ')}
          </span>

          <div className="w-full pt-4 border-t border-slate-100 space-y-2 text-left text-xs text-slate-600">
            <div className="flex justify-between">
              <span className="text-slate-400">Photo Storage:</span>
              <span className="font-medium text-slate-700">
                {photoDataUrl
                  ? isHttpImageUrl(photoDataUrl)
                    ? 'Cloud Image URL'
                    : 'Compact Portrait'
                  : 'Not Uploaded'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Account Type:</span>
              <span className="font-medium text-emerald-700">Verified Portal Account</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Active Session:</span>
              <span className="font-mono text-2xs text-slate-500">
                {new Date(session.loggedInAt).toLocaleTimeString()}
              </span>
            </div>
          </div>
        </div>

        {/* Edit Details & Password */}
        <div className="md:col-span-2 space-y-6">
          {/* Edit Basic Info */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Shield className="w-5 h-5 text-indigo-600" />
              Personal Information &amp; Avatar URL
            </h3>

            <form onSubmit={handleProfileSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Display / Full Name
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Profile Image URL (Auto-filled on Upload, or Paste Image URL)
                </label>
                <div className="relative">
                  <LinkIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="https://... (uploaded photos save here as a compact URL)"
                    value={isHttpImageUrl(photoDataUrl) ? photoDataUrl : photoDataUrl ? '[Compact Portrait Attached — Ready to Save]' : ''}
                    onChange={(e) => setPhotoDataUrl(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Uploaded photos are compressed and saved as a storage URL so the database stays lightweight.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Registered Email (Read-Only)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    disabled
                    value={session.email}
                    className="w-full pl-9 pr-3 py-2 border border-slate-200 bg-slate-50 text-slate-500 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={uploadingPhoto}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium text-xs rounded-lg shadow-xs transition-all flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Changes
                </button>
              </div>
            </form>
          </div>

          {/* Change Password Form */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3">
              <Key className="w-5 h-5 text-indigo-600" />
              Change Login Password
            </h3>

            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                  Current Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showOldPassword ? 'text' : 'password'}
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                    className="w-full pl-9 pr-10 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowOldPassword(!showOldPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                    title={showOldPassword ? 'Hide password' : 'Show password'}
                  >
                    {showOldPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    New Password (Min 6 chars) *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="w-full pl-9 pr-10 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                      title={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1">
                    Confirm New Password *
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      placeholder="••••••••"
                      className="w-full pl-9 pr-10 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors p-1"
                      title={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs rounded-lg shadow-xs transition-all flex items-center gap-1.5"
                >
                  <CheckCircle className="w-3.5 h-3.5" />
                  Update Security Password
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
