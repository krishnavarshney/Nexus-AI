import React, { useState, useEffect, useMemo } from 'react';
import { UserIcon, SettingsIcon, LogOutIcon, ChevronRightIcon } from './Icons';
import { DeleteButton } from './ui/rare';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Avatar, AvatarFallback } from './ui/avatar';
import { Field, FieldGroup, FieldLabel } from './ui/field';
import { AnimatedSegmentedControl } from './ui/animate-ui';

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
    onSave(
      name.trim() || 'User',
      avatar || initials,
      email.trim() || 'workspace@nexus.local',
      bio.trim()
    );
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-lg p-0 gap-0 overflow-hidden max-h-[90dvh] flex flex-col">
        <DialogHeader className="px-5 py-4 border-b border-border/80">
          <DialogTitle>Workspace Profile</DialogTitle>
          <DialogDescription>
            Customize your local workspace identity and session preferences.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 scroll-pane">
            <div className="flex items-center gap-4">
              <Avatar className="size-14 rounded-xl">
                <AvatarFallback className="rounded-xl bg-primary text-primary-foreground text-lg font-semibold tracking-tight">
                  {avatar}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-foreground truncate">{name || 'User'}</h3>
                <p className="text-xs font-mono text-muted-foreground truncate mt-0.5">{email}</p>
              </div>
            </div>

            <AnimatedSegmentedControl<'profile' | 'account'>
              layoutId="profile-modal-tabs"
              value={activeTab}
              onChange={setActiveTab}
              options={[
                { value: 'profile', label: 'Profile', icon: <UserIcon className="size-3.5" /> },
                { value: 'account', label: 'Account', icon: <SettingsIcon className="size-3.5" /> },
              ]}
            />

            {activeTab === 'profile' ? (
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="profile-name">Display Name</FieldLabel>
                  <Input
                    id="profile-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter your display name"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="profile-email">Email</FieldLabel>
                  <Input
                    id="profile-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="profile-bio">Role / Bio</FieldLabel>
                  <Textarea
                    id="profile-bio"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="e.g., Staff engineer working on distributed systems and applied AI."
                    rows={3}
                    className="resize-none"
                  />
                </Field>

                <Field>
                  <FieldLabel>Avatar Monogram</FieldLabel>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={avatar === initials ? 'default' : 'outline'}
                      onClick={() => setAvatar(initials)}
                      className="min-w-[44px] font-mono"
                    >
                      {initials}
                    </Button>
                    {AVATAR_BADGES.map((badge) => (
                      <Button
                        key={badge}
                        type="button"
                        size="sm"
                        variant={avatar === badge ? 'default' : 'outline'}
                        onClick={() => setAvatar(badge)}
                        className="min-w-[44px] font-mono"
                      >
                        {badge}
                      </Button>
                    ))}
                  </div>
                </Field>
              </FieldGroup>
            ) : (
              <div className="space-y-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onLogout}
                  className="w-full h-11 justify-between px-3.5 rounded-xl"
                >
                  <span className="flex items-center gap-2.5">
                    <LogOutIcon className="w-4 h-4 text-muted-foreground" />
                    Sign out of session
                  </span>
                  <ChevronRightIcon className="w-4 h-4 text-muted-foreground" />
                </Button>

                <div className="border border-destructive/30 bg-destructive/5 rounded-xl p-4">
                  <h4 className="text-sm font-semibold text-destructive">Danger Zone</h4>
                  <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-foreground">
                        Reset local profile & workspace
                      </p>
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

          <DialogFooter className="border-t border-border/80 bg-muted/20 px-5 py-3.5">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Cancel
            </Button>
            {activeTab === 'profile' && (
              <Button type="submit" size="sm">
                Save Changes
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};