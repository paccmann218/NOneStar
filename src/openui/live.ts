import { mergeStatements, type ActionPlan, type ElementNode, type OpenUIError } from "@openuidev/lang-core";
import { createRendererRuntime, type RendererRuntime } from "@openuidev/lang-core/runtime";
import { library } from "./library.ts";

export type Tools = Record<string, (args: Record<string, unknown>) => Promise<unknown>>;
export interface Part {
  type: string;
  props: Record<string, any>;
}
export interface Contract {
  title: string;
  tagline: string;
  phone: Part[];
  street: Part[];
  steps: Part[];
}

const isPart = (v: any): v is ElementNode => !!v && typeof v === "object" && typeof v.typeName === "string" && !!v.props;
const parts = (v: unknown): Part[] => (Array.isArray(v) ? v.flat(2).filter(isPart).map((n) => ({ type: n.typeName, props: n.props })) : []);

/**
 * One running OpenUI Lang document. Text streams in, queries resolve, the player taps a plan, the model
 * patches a few lines: every one of those ends in the same onChange, read by the phone and the street alike.
 */
export class LiveContract {
  program = "";
  streaming = true;
  errors: OpenUIError[] = [];
  private rt: RendererRuntime;
  private queued = false;
  private mounted = false;
  private dead = false;
  private act?: (label: string, plan: ActionPlan) => Promise<void>;

  constructor(
    tools: Tools,
    private onChange: (c: Contract, streaming: boolean) => void,
  ) {
    this.rt = createRendererRuntime({
      library,
      toolProvider: () => tools,
      callbacks: () => ({ onError: (e) => (this.errors = e) }),
    });
    this.rt.subscribe(() => this.queue());
  }

  append(text: string) {
    this.program += text;
    this.queue();
  }

  /** Call when the model has finished writing. */
  finish() {
    this.program = this.program.replace(/^\s*```[\w-]*\s*$/gm, "").trim();
    this.streaming = false;
    this.draw();
  }

  /** Applies a few changed statements to the running document, keeping everything else and its state. */
  patch(text: string) {
    const clean = text
      .replace(/^\s*```[\w-]*\s*$/gm, "")
      .split("\n")
      .filter((l) => !/^\s*(root|\$\w+)\s*=/.test(l))
      .join("\n")
      .trim();
    if (!clean) return;
    this.program = mergeStatements(this.program, clean, "root");
    this.draw();
  }

  /** Runs what the document says a button does. No model call is involved. */
  tap(label: string, action: unknown) {
    if (action && this.act) void this.act(label, action as ActionPlan).then(() => this.queue());
  }

  stop() {
    this.dead = true;
    if (this.mounted) this.rt.unmount();
  }

  private queue() {
    if (this.queued || this.dead) return;
    this.queued = true;
    setTimeout(() => {
      this.queued = false;
      if (!this.dead) this.draw();
    }, 30);
  }

  private draw() {
    const { view, tree } = this.rt.render(this.program, this.streaming);
    this.act = (label, plan) => view.triggerAction(label, undefined, plan);
    if (!this.mounted) {
      this.mounted = true;
      this.rt.mount();
    }
    this.rt.commit();
    const p = tree.root?.props as Record<string, unknown> | undefined;
    this.onChange(
      {
        title: typeof p?.title === "string" ? p.title : "",
        tagline: typeof p?.tagline === "string" ? p.tagline : "",
        phone: parts(p?.phone),
        street: parts(p?.street),
        steps: parts(p?.steps),
      },
      this.streaming,
    );
  }
}
