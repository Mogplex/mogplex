import { NavArrowLeft } from "iconoir-react";
import { DialogClose } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";

// Static chrome around the command palette's list (board ov-palette), hoisted
// so it is created once. Styles live in command-palette.css: the back arrow
// shows below 1024px only, the Esc chip and the hint footer from 1024px up.

/** 44px back arrow at the left of the phone input row; closes the palette. */
export const paletteBack = (
  <DialogClose
    aria-label="Close command palette"
    className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-ring inline-flex size-11 shrink-0 items-center justify-center rounded-full outline-none focus-visible:outline-2 lg:hidden [&_svg]:size-5"
  >
    <NavArrowLeft aria-hidden="true" />
  </DialogClose>
);

/** Esc key cap at the right of the desktop input row. */
export const paletteEsc = (
  <Kbd aria-hidden="true" className="mogplex-command-palette-esc">
    Esc
  </Kbd>
);

/** Desktop key hints under the list: navigate, open, close. */
export const paletteFoot = (
  <div aria-hidden="true" className="mogplex-command-palette-foot">
    <span className="mogplex-command-palette-hint">
      <Kbd>↑</Kbd>
      <Kbd>↓</Kbd>
      Navigate
    </span>
    <span className="mogplex-command-palette-hint">
      <Kbd>↵</Kbd>
      Open
    </span>
    <span className="mogplex-command-palette-hint">
      <Kbd>Esc</Kbd>
      Close
    </span>
  </div>
);
