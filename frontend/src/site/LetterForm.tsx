import { useState } from 'react';
import { toast } from '@/components/ui/sonner';
import { TimeoutError, postJSON } from '@/lib/api';
import { LINKS, NEEDS } from './content';

const EMPTY = { name: '', email: '', need: NEEDS[0], message: '' };

/** The contact form, written as the letter it becomes. */
const LetterForm = () => {
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  /** A ready-written email, offered whenever the message may not have arrived. */
  const [mailto, setMailto] = useState<string | null>(null);

  const bind = (key: keyof typeof EMPTY) => ({
    id: `letter-${key}`,
    name: key,
    value: form[key],
    required: true,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
      const { value } = event.target;
      setForm((current) => ({ ...current, [key]: value }));
    },
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    const subject = `Portfolio enquiry: ${form.need}`;
    const offerEmail = () =>
      setMailto(
        `${LINKS.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(form.message)}`
      );

    setMailto(null);
    setSending(true);
    try {
      const { response, data } = await postJSON<{ error?: string; notified?: boolean }>('/api/contact/', {
        name: form.name,
        email: form.email,
        subject,
        message: form.message,
      });
      if (response.ok && data?.notified) {
        toast.success('Sent. I’ll get back to you soon.');
        setForm(EMPTY);
      } else if (response.ok || response.status >= 500 || response.status === 429) {
        // Stored but never emailed, or not accepted at all: I may not see it.
        toast.error('Your message couldn’t be delivered. Please email me directly.');
        offerEmail();
      } else {
        toast.error(data?.error || 'Your message didn’t send. Please try again.');
      }
    } catch (error) {
      toast.error(
        error instanceof TimeoutError
          ? 'The server took too long, it may be waking up. Please try again.'
          : 'Your message didn’t send. Check your connection and try again.'
      );
      offerEmail();
    } finally {
      setSending(false);
    }
  };

  return (
    <form className="site-letter" onSubmit={submit}>
      <p>
        <label htmlFor="letter-name">Hi Shubham, I’m</label>{' '}
        <input {...bind('name')} type="text" autoComplete="name" placeholder="your name" />
        <label htmlFor="letter-need">and I want to build</label>{' '}
        <select {...bind('need')}>
          {NEEDS.map((need) => (
            <option key={need}>{need}</option>
          ))}
        </select>
        <label htmlFor="letter-message">Here’s the idea:</label>{' '}
        <textarea {...bind('message')} rows={2} placeholder="what it should do, and who it’s for" />
        <label htmlFor="letter-email">Write back to me at</label>{' '}
        <input {...bind('email')} type="email" autoComplete="email" placeholder="you@company.com" />
      </p>
      <button type="submit" className="site-button" disabled={sending}>
        {sending ? 'Sending…' : 'Send it'}
      </button>
      {mailto && (
        <p className="site-letter-help" role="alert">
          Your message is still here. <a href={mailto}>Email it to me directly</a>
        </p>
      )}
    </form>
  );
};

export default LetterForm;
