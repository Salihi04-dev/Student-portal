import { Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from './Modal.jsx';

export default function TempPasswordModal({
  open,
  title = 'Temporary password',
  data,
  onClose,
  note = 'The student must change this password on next login.',
}) {
  const copy = async () => {
    if (!data?.password) return;
    try {
      await navigator.clipboard.writeText(data.password);
      toast.success('Temporary password copied');
    } catch {
      toast.error('Copy failed. Please copy it manually.');
    }
  };

  return (
    <Modal open={open} title={title} onClose={onClose} maxWidth="max-w-md">
      <p className="text-sm text-gray-600">Copy this temporary password now. It will not be shown again.</p>
      <div className="mt-4 rounded-lg bg-gray-50 p-4 text-sm">
        <p><span className="font-medium text-gray-700">Name:</span> {data?.name}</p>
        <p><span className="font-medium text-gray-700">Email:</span> {data?.email}</p>
        <p className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 font-mono text-sm text-gray-900">
          <span className="min-w-0 break-all">{data?.password}</span>
          <button type="button" onClick={copy} className="inline-flex shrink-0 items-center gap-1 rounded-md text-indigo-600 hover:text-indigo-700">
            <Copy className="h-4 w-4" />Copy
          </button>
        </p>
        <p className="mt-3 text-xs text-gray-500">{note}</p>
      </div>
      <div className="mt-5 flex justify-end">
        <button type="button" onClick={onClose} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">Done</button>
      </div>
    </Modal>
  );
}
