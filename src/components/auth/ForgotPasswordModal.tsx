import React from 'react';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { ShieldCheck } from 'lucide-react';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => (
  <Modal isOpen={isOpen} onClose={onClose} title="Account recovery" maxWidth="md">
    <div className="space-y-5 py-2">
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <ShieldCheck className="w-6 h-6 shrink-0 text-amber-700" />
        <div>
          <p className="font-bold text-slate-900 text-sm">Email password recovery is not configured.</p>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            No verification code has been sent. Contact your platform administrator for account support.
            If you can still sign in, use Change Password in your profile.
          </p>
        </div>
      </div>
      <Button type="button" onClick={onClose} className="w-full">Back to sign in</Button>
    </div>
  </Modal>
);
