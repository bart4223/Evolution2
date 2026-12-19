// The Mac app: Dock icon and application menu, both built from the command table.
// Outside the installed app none of this exists and nothing here runs.

import { COMMANDS } from "../core/index.ts";

interface MenuItem {
  label?: string;
  role?: string;
  type?: "normal" | "separator" | "checkbox";
  accelerator?: string;
  checked?: boolean;
  submenu?: MenuItem[];
  click?: (item: { checked?: boolean }) => void;
}

interface DesktopApi {
  Menu?: { setApplicationMenu(template: MenuItem[] | null): Promise<void> };
  app?: { dock?: { setIcon(dataUrl: string): Promise<unknown> } };
}

const SECTIONS = ["File", "Simulation", "Habitat", "View"] as const;

/**
 * The menu template: a menu per section, items from the command table, the Edit menu of the system
 * (so Cmd+C and Cmd+V work in text fields). Items run the same command lines as the console.
 */
export function menuTemplate(run: (line: string) => void, modern: boolean): MenuItem[] {
  const build = (section: string): MenuItem => ({
    label: section,
    submenu: COMMANDS.filter((c) => c.menu?.section === section).map((c): MenuItem => {
      const m = c.menu as NonNullable<typeof c.menu>;
      const item: MenuItem = { label: m.label };
      if (m.accel) item.accelerator = m.accel;
      if (m.checkbox) {
        item.type = "checkbox";
        item.checked = modern;
        item.click = (i) => run(i.checked ? `${c.name} modern` : `${c.name} classic`);
      } else item.click = () => run(c.name);
      return item;
    }),
  });
  const [file, simulation, habitat, view] = SECTIONS.map(build) as [MenuItem, MenuItem, MenuItem, MenuItem];
  return [file, { role: "editMenu" }, simulation, habitat, view];
}

/** The app icon: a dark rounded square with a glider of green cells. */
function drawIcon(): string {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  if (!g) return "";
  g.fillStyle = "#1d2b24";
  g.beginPath();
  g.roundRect(8, 8, size - 16, size - 16, 52);
  g.fill();
  const cell = 34;
  const gap = 6;
  const origin = (size - (cell * 5 + gap * 4)) / 2;
  g.strokeStyle = "#2c4338";
  g.lineWidth = 2;
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) g.strokeRect(origin + x * (cell + gap), origin + y * (cell + gap), cell, cell);
  const glider: Array<[number, number, string]> = [
    [1, 0, "#7bd88f"],
    [2, 1, "#4fbf8f"],
    [0, 2, "#7bd88f"],
    [1, 2, "#a8e6b4"],
    [2, 2, "#4fbf8f"],
  ];
  for (const [x, y, c] of glider) {
    g.fillStyle = c;
    g.beginPath();
    g.roundRect(origin + x * (cell + gap), origin + y * (cell + gap), cell, cell, 7);
    g.fill();
  }
  return canvas.toDataURL("image/png");
}

export interface DesktopHandle {
  /** Rebuilds the menu (its look checkbox shows the current state). */
  refresh(modern: boolean): void;
}

/** Sets up icon and menu when the page runs in the installed app; otherwise does nothing. */
export async function setupDesktop(run: (line: string) => void): Promise<DesktopHandle | null> {
  const claude = (window as unknown as { claude?: { use(name: string): Promise<unknown> } }).claude;
  if (!claude || typeof claude.use !== "function") return null;
  let desktop: DesktopApi | null = null;
  try {
    desktop = (await claude.use("desktop")) as DesktopApi | null;
  } catch {
    return null;
  }
  if (!desktop?.Menu) return null;
  const menu = desktop.Menu;
  desktop.app?.dock?.setIcon(drawIcon()).catch(() => undefined);
  const refresh = (modern: boolean): void => {
    menu.setApplicationMenu(menuTemplate(run, modern)).catch(() => undefined);
  };
  return { refresh };
}
