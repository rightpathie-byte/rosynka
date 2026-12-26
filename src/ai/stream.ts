// The model writes JSON, the buyer reads sentences as they appear (07-ai §3.3). Pure.
// The text is the LAST field, so the products it is about are already known when its first word comes.
import { PICK_FIELDS, type Final } from "./format";

/** The end of a sentence or of a line of a list. */
const END = /[.!?…]+["»”)]*(?=\s)|\n/g;

export class SentenceStream {
  private raw = "";
  private at = -1;
  private given = 0;
  private text = "";
  private escape = "";
  private closed = false;

  constructor(private readonly onSentence: (sentence: string, picks: Pick<Final, "product_ids" | "variant_ids">) => void) {}

  push(piece: string): void {
    this.raw += piece;
    if (this.at < 0) {
      const start = /"text"\s*:\s*"/.exec(this.raw);
      if (!start) return;
      this.at = start.index + start[0].length;
    }
    for (; this.at < this.raw.length && !this.closed; this.at++) this.char(this.raw[this.at]!);
    END.lastIndex = this.given;
    let end = this.given;
    for (let m = END.exec(this.text); m; m = END.exec(this.text)) {
      // «1.» of a list belongs to the words after it.
      if (!/(^|\n)\s*\d+\.$/.test(this.text.slice(0, END.lastIndex))) end = END.lastIndex;
    }
    if (this.closed) end = this.text.length;
    if (end > this.given) {
      this.onSentence(this.text.slice(this.given, end), this.picks());
      this.given = end;
    }
  }

  private char(c: string): void {
    if (this.escape) {
      this.escape += c;
      if (this.escape[1] === "u" && this.escape.length < 6) return;
      try {
        this.text += JSON.parse(`"${this.escape}"`) as string;
      } catch {
        /* a broken escape is dropped */
      }
      this.escape = "";
    } else if (c === "\\") this.escape = c;
    else if (c === '"') this.closed = true;
    else this.text += c;
  }

  private picks(): Pick<Final, "product_ids" | "variant_ids"> {
    const list = (field: string): string[] => {
      const found = new RegExp(`"${field}"\\s*:\\s*\\[([^\\]]*)\\]`).exec(this.raw)?.[1] ?? "";
      return [...found.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    };
    return { product_ids: list(PICK_FIELDS[0]), variant_ids: list(PICK_FIELDS[1]) };
  }
}
