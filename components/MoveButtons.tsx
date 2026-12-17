import { moveItem } from "@/app/(app)/actions";

/** Up and Down buttons that reorder one item in a list (habits, goals, Substack ideas). */
export function MoveButtons({ list, id, name, first, last }: { list: "habits" | "goals" | "ideas"; id: number; name: string; first: boolean; last: boolean }) {
  return (
    <span className="move">
      <form action={moveItem}>
        <input type="hidden" name="list" value={list} /><input type="hidden" name="id" value={id} /><input type="hidden" name="dir" value="up" />
        <button type="submit" className="ghost" disabled={first} aria-label={`Move ${name} up`}>↑</button>
      </form>
      <form action={moveItem}>
        <input type="hidden" name="list" value={list} /><input type="hidden" name="id" value={id} /><input type="hidden" name="dir" value="down" />
        <button type="submit" className="ghost" disabled={last} aria-label={`Move ${name} down`}>↓</button>
      </form>
    </span>
  );
}
