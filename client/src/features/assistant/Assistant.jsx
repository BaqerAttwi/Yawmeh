import React, { useState } from 'react';
import { Sparkles, ArrowUpRight, Send } from 'lucide-react';

export function Assistant({ mode, api, data }) {
  const [provider, setProvider] = useState('openai'),
    [messages, setMessages] = useState([]),
    [input, setInput] = useState(''),
    [share, setShare] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function send(e) {
    e.preventDefault();
    if (!input.trim() || busy) return;
    if (mode === 'demo') {
      setError(
        'Sign out of the demo and sign in to your real account to chat. Your administrator must configure an AI API key first.'
      );
      return;
    }
    const next = [...messages, { role: 'user', content: input.trim() }];
    setBusy(true);
    setError('');
    try {
      const result = await api('/chat', 'POST', {
        messages: next.slice(-29),
        shareContext: share,
        provider,
      });
      setMessages([...next, { role: 'assistant', content: result.reply }]);
      setInput('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card chat-card">
      <div className="chat-heading">
        <div className="sparkle-box">
          <Sparkles size={23} />
        </div>
        <div>
          <h3>Your thinking partner</h3>
          <p>
            {mode === 'demo'
              ? 'Connect to begin'
              : data.connections?.providers?.[provider]
                ? 'API configured'
                : 'API key required'}
          </p>
        </div>
        <select
          aria-label="AI provider"
          value={provider}
          disabled={busy}
          onChange={(e) => {
            setProvider(e.target.value);
            setMessages([]);
            setError('');
            setShare(false);
          }}
        >
          <option value="openai">OpenAI</option>
          <option value="claude">Claude</option>
          <option value="gemini">Gemini</option>
        </select>
      </div>
      <div className="chat-messages">
        {!messages.length && (
          <div className="chat-welcome">
            <span>✦</span>
            <h2>A little clarity goes a long way.</h2>
            <p>
              Talk through your budget, untangle a busy day,
              <br />
              or find a small next step.
            </p>
            <div>
              {[
                'Help me plan a balanced day',
                'How can I save a little more?',
                'Help me review my spending',
              ].map((s) => (
                <button className="secondary" key={s} onClick={() => setInput(s)}>
                  {s}
                  <ArrowUpRight size={14} />
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={'chat-message ' + m.role}>
            <small>{m.role === 'user' ? 'You' : 'yawmeh.me'}</small>
            <p>{m.content}</p>
          </div>
        ))}
        {busy && <p className="muted">Thinking it through…</p>}
      </div>
      <form className="chat-input-area" onSubmit={send}>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <label className="context-toggle">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          Share my summary from apps I can access with{' '}
          {provider === 'openai' ? 'OpenAI' : provider === 'claude' ? 'Anthropic' : 'Google'} for
          this conversation
        </label>
        <div className="chat-input">
          <textarea
            value={input}
            maxLength={6000}
            onChange={(e) => setInput(e.target.value)}
            placeholder="What’s on your mind?"
            aria-label="Message to AI"
            rows={2}
          />
          <button className="primary" disabled={busy || !input.trim()} aria-label="Send message">
            <Send size={18} />
          </button>
        </div>
        <small>AI suggestions are a starting point. You’re always in control.</small>
      </form>
    </section>
  );
}
