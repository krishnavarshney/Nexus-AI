import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { XIcon, UserIcon, SettingsIcon, LogOutIcon, ChevronRightIcon } from './Icons';
import { modalOverlayVariants, modalContentVariants } from '../lib/variants';
import { DeleteButton } from './ui/rare';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userName: string;
  userAvatar: string;
  userEmail?: string;
  userBio?: string;
  onSave: (name: string, avatar: string, email?: string, bio?: string) => void;
  onLogout: () => void;
  onResetWorkspace?: () => void;
}

const getInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .map((n) => n[0])
    .slice(0, 2)
    .join('')
    .toUpperCase() || 'U';

const AVATAR_BADGES = ['NX', 'AI', 'DEV', 'OPS', 'LAB', 'PRO'];

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  userName,
  userAvatar,
  userEmail = 'workspace@nexus.local',
  userBio = '',
  onSave,
  onLogout,
  onResetWorkspace,
}) => {
  const [name, setName] = useState(userName);
  const [avatar, setAvatar] = useState(userAvatar);
  const [email, setEmail] = useState(userEmail);
  const [bio, setBio] = useState(userBio);
  const [activeTab, setActiveTab] = useState<'profile' | 'account'>('profile');

  useEffect(() => {
    if (isOpen) {
      setName(userName);
      setAvatar(userAvatar);
      setEmail(userEmail);
      setBio(userBio);
      setActiveTab('profile');
    }
  }, [isOpen, userName, userAvatar, userEmail, userBio]);

  const initials = useMemo(() => getInitials(name), [name]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(name.trim() || 'User', avatar || initials, email.trim() || 'workspace@nexus.local', bio.trim());
  };

  if (!isOpen) return null;

  return (
    <motion.div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={onClose}
      variants={modalOverlayVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      aria-modal="true"
    >
      <motion.div
        onClick={(e) => e.stopPropagation()}
        className="bg-card w-full max-w-lg rounded-2xl border border-border shadow-2xl flex flex-col max-h-[90dvh] overflow-hidden"
        variants={modalContentVariants}
        role="dialog"
      >
        <header className="flex justify-between items-center px-5 py-4 border-b border-border flex-shrink-0">
          <h2 className="text-base font-semibold text-foreground">Workspace Profile</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile dialog"
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <XIcon className="w-4 h-4" />
          </button>
        </header>

        <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-xl bg-primary text-primary-foreground border border-border flex items-center justify-center font-semibold text-xl tracking-tight flex-shrink-0">
                {avatar}
              </div>
              <div className="min-w-0">
                <h3 className="text-lg font-semibold text-foreground truncate">{name || 'User'}</h3>
                <p className="text-xs font-mono text-muted-foreground truncate mt-0.5">{email}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-muted/70 border border-border w-fit">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-md text-xs font-medium transition-colors ${
                  activeTab === 'profile'
                    ? 'bg-background text-foreground shadow-sm border border-border/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <UserIcon className="w-3.5 h-3.5" />
                Profile
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('account')}
                className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-md text-xs font-medium transition-colors ${
                  activeTab === 'account'
                    ? 'bg-background text-foreground shadow-sm border border-border/60'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <SettingsIcon className="w-3.5 h-3.5" />
                Account
              </button>
            </div>

            {activeTab === 'profile' ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="profile-name" className="block text-xs font-medium text-foreground">
                    Display Name
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your display name"
                    className="w-full min-h-[40px] bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-foreground/50 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-email" className="block text-xs font-medium text-foreground">
                    Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full min-h-[40px] bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-foreground/50 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-bio" className="block text-xs font-medium text-foreground">
                    Role / Bio
                  </label>
                  <textarea
                    id="profile-bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="e.g., Staff engineer working on distributed systems and applied AI."
                    rows={3}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-foreground/50 focus:outline-none resize-none"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-foreground">Avatar Monogram</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAvatar(initials)}
                      className={`min-w-[44px] h-10 px-2.5 rounded-lg text-xs font-semibold font-mono border transition-colors ${
                        avatar === initials
                          ? 'bg-primary text-primary-foreground border-primary'
                          : 'bg-muted/50 text-foreground border-border hover:bg-muted'
                      }`}
                    >
                      {initials}
                    </button>
                    {AVATAR_BADGES.map((badge) => (
                      <button
                        key={badge}
                        type="button"
                        onClick={() => setAvatar(badge)}
                        className={`min-w-[44px] h-10 px-2.5 rounded-lg text-xs font-semibold font-mono border transition-colors ${
                          avatar === badge
                            ? 'bg-primary text-primary-foreground border-primary'
                            : 'bg-muted/50 text-muted-foreground border-border hover:text-foreground hover:bg-muted'
                        }`}
                      >
                        {badge}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-border bg-background hover:bg-muted text-sm font-medium text-foreground transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <LogOutIcon className="w-4 h-4 text-muted-foreground" />
                    Sign out of session
                  </span>
                  <ChevronRightIcon className="w-4 h-4 text-muted-foreground" />
                </button>

                <div className="border border-red-500/30 bg-red-500/5 rounded-xl p-4">
                  <h4 className="text-sm font-semibold text-red-600 dark:text-red-400">Danger Zone</h4>
                  <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-foreground">Reset local profile & workspace</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Clears stored conversations, folders, and local preferences from this browser.
                      </p>
                    </div>
                    <DeleteButton
                      variant="solid"
                      size="sm"
                      label="Reset All"
                      confirmLabel="Confirm Reset"
                      onConfirm={() => {
                        onResetWorkspace?.();
                        onClose();
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <footer className="flex justify-end gap-2.5 px-5 py-3.5 bg-muted/20 border-t border-border flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-lg text-xs font-medium border border-border bg-background hover:bg-muted text-foreground transition-colors"
            >
              Cancel
            </button>
            {activeTab === 'profile' && (
              <button
                type="submit"
                className="min-h-[40px] px-4 rounded-lg text-xs font-semibold bg-primary hover:bg-primary/90 text-primary-foreground transition-colors"
              >
                Save Changes
              </button>
            )}
          </footer>
        </form>
      </motion.div>
    </motion.div>
  );
};