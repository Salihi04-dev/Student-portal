import { useMemo, useState } from 'react';
import { CreditCard, Receipt, Wallet } from 'lucide-react';
import PageHeader from '../../components/common/PageHeader.jsx';
import Modal from '../../components/common/Modal.jsx';
import StatusBadge from '../../components/common/StatusBadge.jsx';
import { formatDate } from '../../lib/formatters.js';

const MOCK_INVOICES = [
  {
    id: 'INV-2025-001',
    session: '2025/2026',
    semester: 'First',
    description: 'Tuition — First semester',
    amount: 45000,
    status: 'paid',
    dueDate: '2025-09-15',
    paidOn: '2025-09-10',
    receiptNumber: 'RCT-2025-001',
    method: 'Bank transfer',
  },
  {
    id: 'INV-2025-002',
    session: '2025/2026',
    semester: 'First',
    description: 'Examination fee',
    amount: 5000,
    status: 'paid',
    dueDate: '2025-09-15',
    paidOn: '2025-09-10',
    receiptNumber: 'RCT-2025-002',
    method: 'Bank transfer',
  },
  {
    id: 'INV-2026-001',
    session: '2025/2026',
    semester: 'Second',
    description: 'Tuition — Second semester',
    amount: 45000,
    status: 'outstanding',
    dueDate: '2026-01-20',
  },
  {
    id: 'INV-2026-002',
    session: '2025/2026',
    semester: 'Second',
    description: 'Library and ICT levy',
    amount: 7500,
    status: 'outstanding',
    dueDate: '2026-01-20',
  },
];

const currency = new Intl.NumberFormat('en-KE', {
  style: 'currency',
  currency: 'KES',
  maximumFractionDigits: 0,
});

function formatCurrency(value) {
  return currency.format(Number(value) || 0);
}

export default function StudentFeesPage() {
  const [receipt, setReceipt] = useState(null);

  const summary = useMemo(() => {
    const billed = MOCK_INVOICES.reduce((sum, invoice) => sum + invoice.amount, 0);
    const paid = MOCK_INVOICES.filter((invoice) => invoice.status === 'paid')
      .reduce((sum, invoice) => sum + invoice.amount, 0);
    return { billed, paid, outstanding: billed - paid };
  }, []);

  return (
    <div>
      <PageHeader
        title="Fees"
        description="Invoices, receipts, and payment history for the current session."
      />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Total billed', value: summary.billed, icon: Wallet },
          { label: 'Total paid', value: summary.paid, icon: Receipt },
          { label: 'Outstanding', value: summary.outstanding, icon: CreditCard },
        ].map(({ label, value, icon }) => {
          const Icon = icon;
          return (
            <div key={label} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">{label}</p>
                  <p className="mt-2 text-2xl font-semibold text-gray-900">{formatCurrency(value)}</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-3 text-indigo-600"><Icon className="h-5 w-5" /></div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-100 bg-white shadow-sm">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-5 py-3 font-medium">Invoice</th>
              <th className="px-5 py-3 font-medium">Description</th>
              <th className="px-5 py-3 font-medium">Session</th>
              <th className="px-5 py-3 font-medium">Amount</th>
              <th className="px-5 py-3 font-medium">Due date</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {MOCK_INVOICES.map((invoice) => (
              <tr key={invoice.id}>
                <td className="px-5 py-3 font-medium text-gray-900">{invoice.id}</td>
                <td className="px-5 py-3 text-gray-600">{invoice.description}</td>
                <td className="px-5 py-3 text-gray-600">{invoice.session} · {invoice.semester}</td>
                <td className="px-5 py-3 font-medium text-gray-900">{formatCurrency(invoice.amount)}</td>
                <td className="px-5 py-3 text-gray-600">{formatDate(invoice.dueDate)}</td>
                <td className="px-5 py-3">
                  <StatusBadge status={invoice.status} label={invoice.status === 'paid' ? 'Paid' : 'Outstanding'} />
                </td>
                <td className="px-5 py-3 text-right">
                  {invoice.status === 'paid' ? (
                    <button
                      type="button"
                      onClick={() => setReceipt(invoice)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                      <Receipt className="h-3.5 w-3.5" /> View receipt
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Pay now
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-4 text-xs text-gray-400">
        This is a demonstration page. No payment is processed and no card details are collected.
      </p>

      <Modal open={!!receipt} title="Payment receipt" onClose={() => setReceipt(null)}>
        {receipt && (
          <div className="space-y-4">
            <div className="rounded-xl border border-dashed border-gray-300 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs uppercase tracking-wide text-gray-400">Receipt number</p>
                  <p className="font-semibold text-gray-900">{receipt.receiptNumber}</p>
                </div>
                <StatusBadge status="paid" label="Paid" />
              </div>
              <dl className="mt-4 space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Invoice</dt>
                  <dd className="font-medium text-gray-900">{receipt.id}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Description</dt>
                  <dd className="text-right text-gray-900">{receipt.description}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Session</dt>
                  <dd className="text-gray-900">{receipt.session} · {receipt.semester}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Amount</dt>
                  <dd className="font-semibold text-gray-900">{formatCurrency(receipt.amount)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Paid on</dt>
                  <dd className="text-gray-900">{formatDate(receipt.paidOn)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-gray-500">Method</dt>
                  <dd className="text-gray-900">{receipt.method}</dd>
                </div>
              </dl>
            </div>
            <p className="text-center text-xs text-gray-400">Thank you for your payment.</p>
            <div className="flex justify-end">
              <button type="button" onClick={() => setReceipt(null)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
