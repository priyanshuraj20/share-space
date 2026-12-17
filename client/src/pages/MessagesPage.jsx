import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquare, Send, Search } from 'lucide-react';
import api, { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { formatDate } from '../utils/formatters';

export default function MessagesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState(searchParams.get('booking') || '');
  const [messages, setMessages] = useState([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [draft, setDraft] = useState('');
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoadingConvos(true);
    api
      .get('/messages/conversations')
      .then(({ data }) => {
        const list = data.conversations || [];
        setConversations(list);
        if (!selectedId && list.length > 0) {
          setSelectedId(list[0].id);
        }
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load conversations')))
      .finally(() => setLoadingConvos(false));
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    setError('');
    api
      .get(`/messages/${selectedId}`)
      .then(({ data }) => setMessages(data.messages || []))
      .catch((err) => setError(getErrorMessage(err, 'Failed to load messages')))
      .finally(() => setLoadingMsgs(false));
  }, [selectedId]);

  const filteredConvos = useMemo(() => {
    return conversations.filter((c) => {
      if (filter === 'completed' && c.status !== 'RETURNED') return false;
      if (filter === 'active' && !['PENDING', 'APPROVED', 'BORROWED', 'RETURN_REQUESTED'].includes(c.status)) {
        return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const otherName = c.roleInBooking === 'OWNER' ? c.borrower?.name : c.owner?.name;
        return (
          c.resource?.title?.toLowerCase().includes(q) ||
          otherName?.toLowerCase().includes(q) ||
          c.status.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [conversations, filter, search]);

  const selectedConvo = conversations.find((c) => c.id === selectedId) || null;

  async function handleSend(e) {
    e.preventDefault();
    if (!selectedId || !draft.trim()) return;
    setSending(true);
    setError('');
    try {
      const { data } = await api.post(`/messages/${selectedId}`, { content: draft.trim() });
      setMessages((prev) => [...prev, data.message]);
      setDraft('');
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to send message'));
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Messages</h1>
        <p className="text-sm text-slate-500">
          Coordinate pickup, item condition, and returns directly between owner and renter
        </p>
      </div>

      {error && <div className="rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700">{error}</div>}

      <div className="grid min-h-[520px] grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid-cols-3">
        <div className="border-b border-slate-200 p-3 md:border-b-0 md:border-r">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search user, item, or status..."
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="mt-2 flex gap-1.5">
            {[
              ['all', 'All'],
              ['active', 'Active'],
              ['completed', 'Completed'],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  filter === key ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="mt-3 max-h-[400px] space-y-1.5 overflow-y-auto">
            {loadingConvos ? (
              <p className="py-8 text-center text-xs text-slate-500">Loading conversations...</p>
            ) : filteredConvos.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">No booking conversations yet.</p>
            ) : (
              filteredConvos.map((c) => {
                const other = c.roleInBooking === 'OWNER' ? c.borrower : c.owner;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(c.id);
                      setSearchParams({ booking: c.id });
                    }}
                    className={`w-full rounded-xl p-3 text-left transition ${
                      selectedId === c.id ? 'bg-indigo-50' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {c.resource?.title}
                      </span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {c.roleInBooking === 'OWNER' ? 'Renter' : 'Owner'}: {other?.name}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-400">
                      {c.lastMessage ? c.lastMessage.content : 'No messages yet'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="flex flex-col md:col-span-2">
          {!selectedConvo ? (
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
              <div className="rounded-xl bg-slate-100 p-3 text-slate-400">
                <MessageSquare className="h-6 w-6" />
              </div>
              <p className="mt-3 text-base font-semibold text-slate-800">Select a Conversation</p>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Choose a booking from the left list to coordinate pickup, verify item condition, and
                confirm returns.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <div>
                  <p className="font-semibold text-slate-900">{selectedConvo.resource?.title}</p>
                  <p className="text-xs text-slate-500">
                    {formatDate(selectedConvo.startDate)} → {formatDate(selectedConvo.endDate)} ·{' '}
                    {selectedConvo.roleInBooking === 'OWNER'
                      ? `Renter: ${selectedConvo.borrower?.name}`
                      : `Owner: ${selectedConvo.owner?.name}`}
                  </p>
                </div>
                <StatusBadge status={selectedConvo.status} />
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                {loadingMsgs ? (
                  <p className="text-center text-xs text-slate-500">Loading messages...</p>
                ) : messages.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    No messages yet. Start the conversation below!
                  </p>
                ) : (
                  messages.map((m) => {
                    const isMe = m.senderId === user?.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                      >
                        <span className="mb-0.5 text-[11px] text-slate-400">{m.sender?.name}</span>
                        <div
                          className={`max-w-md rounded-2xl px-3.5 py-2 text-sm ${
                            isMe
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-900'
                          }`}
                        >
                          {m.content}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2 border-t border-slate-200 p-3"
              >
                <input
                  type="text"
                  required
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Send className="h-4 w-4" /> Send
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
