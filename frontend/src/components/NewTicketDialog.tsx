import { FormEvent, useEffect, useRef, useState } from "react";
import { createTicket, Meta, Ticket } from "../api";

type Props = { meta: Meta; onClose: () => void; onCreated: (ticket: Ticket) => void };

export default function NewTicketDialog({ meta, onClose, onCreated }: Props) {
  const [organizationId, setOrganizationId] = useState("");
  const [contactId, setContactId] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState("Normal");
  const [assignee, setAssignee] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
  }, []);

  const people = meta.contacts.filter((c) => String(c.organization_id) === organizationId);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!contactId || !subject.trim() || !message.trim()) {
      setError("Choose a customer and fill in the subject and the message.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const ticket = await createTicket({
        subject: subject.trim(),
        contact_id: Number(contactId),
        priority,
        assignee_id: assignee ? Number(assignee) : null,
        message: message.trim(),
      });
      onCreated(ticket);
    } catch {
      setError("The ticket could not be saved. Please try again.");
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="dialog" aria-labelledby="new-ticket-title" onClose={onClose}>
      <form onSubmit={submit} className="form">
        <h2 id="new-ticket-title">New ticket</h2>
        <p className="hint">Add a ticket for a customer who emailed or phoned.</p>

        <label>
          Customer organization
          <select
            value={organizationId}
            onChange={(e) => {
              setOrganizationId(e.target.value);
              setContactId("");
            }}
          >
            <option value="">Choose an organization</option>
            {meta.organizations.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Customer
          <select aria-label="Customer" value={contactId} onChange={(e) => setContactId(e.target.value)} disabled={!organizationId}>
            <option value="">Choose a contact</option>
            {people.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Subject
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
        </label>

        <label>
          What the customer said
          <textarea rows={4} value={message} onChange={(e) => setMessage(e.target.value)} />
        </label>

        <div className="row">
          <label>
            Priority
            <select value={priority} onChange={(e) => setPriority(e.target.value)}>
              {meta.priorities.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label>
            Assignee
            <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Nobody yet</option>
              {meta.team.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button type="button" className="button secondary" onClick={() => dialogRef.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            Add ticket
          </button>
        </div>
      </form>
    </dialog>
  );
}
