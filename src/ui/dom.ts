// Tiny helpers for building elements.

type Props = Record<string, string | number | boolean | undefined>;

/** Creates an element. Props are set as DOM properties when they exist, else as attributes. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (key === "class") el.className = String(value);
    else if (key in el) (el as unknown as Record<string, unknown>)[key] = value;
    else el.setAttribute(key, String(value));
  }
  for (const child of children) el.append(child);
  return el;
}

export function option(value: string, label: string): HTMLOptionElement {
  return h("option", { value, textContent: label });
}
