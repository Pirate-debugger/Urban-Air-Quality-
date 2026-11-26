import { useRef, useState, type SyntheticEvent } from 'react';
import { Bot, Send } from 'lucide-react';
import { askAssistant } from '../api/client.js';
import type { AssistantMessage, AssistantReply, HouseholdProfile } from '../../api/_shared/types.js';
import { getErrorMessage } from '../utils/errors.js';

interface AssistantChatPanelProps {
  profile: HouseholdProfile;
  locationName: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  replyMeta?: AssistantReply;
}

const QUICK_PROMPTS: readonly string[] = [
  'When is the safest 15-minute window to open windows today?',
  'How do I build a low-cost Corsi-Rosenthal box for our room?',
  'What mask and school commute habits protect kids best in winter smog?',
  'How much difference does switching gas simmering to induction make?',
];

export function AssistantChatPanel({ profile, locationName }: AssistantChatPanelProps) {
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Ask me anything about navigating winter smog in ${locationName}—from window-opening timing and DIY filter sizing to low-emission commutes, indoor cooking swaps, and neighborhood action.`,
    },
  ]);
  const [question, setQuestion] = useState('');
  const [mode, setMode] = useState<'detailed' | 'fast'>('detailed');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const seqRef = useRef(0);

  const sendQuestion = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (trimmed.length < 2 || isSending) return;

    seqRef.current += 1;
    const userTurnId = `u-${seqRef.current}`;
    const userTurn: ChatTurn = {
      id: userTurnId,
      role: 'user',
      text: trimmed,
    };

    const historyPayload: AssistantMessage[] = turns
      .filter((t) => t.id !== 'welcome')
      .slice(-6)
      .map((t) => ({
        role: t.role,
        content: t.text,
        timestampIso: new Date().toISOString(),
      }));

    setTurns((prev) => [...prev, userTurn]);
    setQuestion('');
    setIsSending(true);
    setErrorMsg(null);

    try {
      const { reply } = await askAssistant({
        profile,
        question: trimmed,
        history: historyPayload,
        mode,
      });

      seqRef.current += 1;
      const assistantTurnId = `a-${seqRef.current}`;
      setTurns((prev) => [
        ...prev,
        {
          id: assistantTurnId,
          role: 'assistant',
          text: reply.answer,
          replyMeta: reply,
        },
      ]);
    } catch (err: unknown) {
      setErrorMsg(getErrorMessage(err, 'Unable to reach assistant.'));
    } finally {
      setIsSending(false);
    }
  };

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendQuestion(question);
  };

  return (
    <div>
      <div className="header-inner">
        <h3 className="section-heading">
          <Bot size={18} aria-hidden="true" />
          Conversational Air Quality Advisor
        </h3>

        <div className="field-group">
          <label htmlFor="assistant-mode" className="field-label">
            Model Speed / Depth
          </label>
          <select
            id="assistant-mode"
            className="input-control"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as 'detailed' | 'fast');
            }}
          >
            <option value="detailed">Detailed Reasoning (Gemini 3.8 Flash)</option>
            <option value="fast">Ultra-Fast Answers (Gemini 3.5 Flash-Lite)</option>
          </select>
        </div>
      </div>

      <div className="quick-prompts" aria-label="Suggested questions">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="btn btn--secondary"
            disabled={isSending}
            onClick={() => {
              void sendQuestion(q);
            }}
          >
            {q}
          </button>
        ))}
      </div>

      <div
        className="chat-log"
        role="region"
        aria-label="Assistant conversation"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- WCAG 2.1.1: scrollable region must be keyboard-focusable
        tabIndex={0}
      >
        <div role="log" aria-live="polite" className="form-stack">
          {turns.map((turn, turnIdx) => (
            <div
              key={turn.id}
              className={`chat-bubble ${turn.role === 'user' ? 'chat-bubble--user' : 'chat-bubble--assistant'}`}
            >
              <p className="chat-sender">
                {turn.role === 'user' ? 'You' : 'AeroShield Advisor'}
              </p>
              <p>{turn.text}</p>
              {turn.replyMeta && (
                <>
                  <ul>
                    {turn.replyMeta.keyTakeaways.map((item) => (
                      <li key={`${turn.id}-${item}`}>{item}</li>
                    ))}
                  </ul>
                  <div className="why-box">
                    <strong>Impact Note:</strong> {turn.replyMeta.estimatedImpactNote}
                  </div>
                  {turnIdx === turns.length - 1 && turn.replyMeta.suggestedFollowUps.length > 0 && (
                    <div className="quick-prompts" aria-label="Follow-up questions">
                      {turn.replyMeta.suggestedFollowUps.map((followUp) => (
                        <button
                          key={followUp}
                          type="button"
                          className="btn btn--secondary"
                          disabled={isSending}
                          onClick={() => {
                            void sendQuestion(followUp);
                          }}
                        >
                          {followUp}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
        </div>
      </div>

      {errorMsg && (
        <p className="error-banner" role="alert">
          {errorMsg}
        </p>
      )}

      <form className="form-stack" onSubmit={handleSubmit}>
        <div className="field-group">
          <label htmlFor="assistant-question" className="field-label">
            Ask a follow-up tailored to your home and location
          </label>
          <div className="chat-input-row">
            <input
              id="assistant-question"
              type="text"
              maxLength={500}
              className="input-control"
              placeholder="e.g., Is an evening walk safe after 7 PM?"
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
              }}
            />
            <button
              type="submit"
              className="btn btn--primary"
              disabled={isSending || question.trim().length < 2}
            >
              <Send size={16} aria-hidden="true" />
              {isSending ? 'Thinking...' : 'Ask Advisor'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
