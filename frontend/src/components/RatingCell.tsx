import { Ticket } from "../api";

export function Stars({ value }: { value: number }) {
  return (
    <span className="stars" aria-hidden="true">
      {"★".repeat(value)}
      <span className="stars-off">{"★".repeat(5 - value)}</span>
    </span>
  );
}

/** The rating and comment for a ticket in the list, or the survey link for a solved ticket without one. */
export default function RatingCell({ ticket }: { ticket: Ticket }) {
  if (ticket.rating) {
    return (
      <div>
        <span title={`${ticket.rating} out of 5`}>
          <Stars value={ticket.rating} />
          <span className="visually-hidden">{ticket.rating} out of 5</span>
        </span>
        {ticket.rating_comment && <div className="rating-comment">{ticket.rating_comment}</div>}
      </div>
    );
  }
  if (ticket.status === "Solved") {
    return (
      <a href={`/satisfaction/${ticket.number}`} target="_blank" rel="noreferrer" className="survey-link" onClick={(e) => e.stopPropagation()}>
        Satisfaction page<span className="visually-hidden"> for ticket {ticket.number}</span>
      </a>
    );
  }
  return <span className="muted">-</span>;
}
