"use client";

import { useState } from "react";
import { useDictionary } from "@/i18n/LocaleProvider";
import { useInteraction } from "@/store/interaction";
import { PanelShell } from "./PanelShell";

/**
 * Project Genesis's sheet, read at its stand in the Lab (the brief "Acesso ao Genesis 07", 20 Dec
 * 2026): its name, that it is being planned, the question it asks, what it would explore — and that
 * there is no working prototype — and the subjects it may go on to one day. A concept, shown as one:
 * nothing here runs, listens, answers or asks for anything, and nothing in it can be picked. The
 * camera has framed the chamber on the left of the picture (lab/genesisView.ts); the sheet is a card
 * on the right — on a phone, along the foot of the screen, and it folds down to its head so that the
 * figure is seen whole. While it is open the character and the camera keep still (PanelShell); its
 * way out, Escape, a tap beside it and its corner button give the walk and the focus back.
 */
export function GenesisPanel() {
  const { genesis } = useDictionary();
  const close = useInteraction((state) => state.close);
  const [folded, setFolded] = useState(false);

  return (
    <PanelShell label={genesis.status} title={genesis.name} testId="genesis-panel" layout="aside" scene>
      <div data-folded={folded} data-testid="genesis-sheet">
        <button
          type="button"
          className="hq-label hq-link -mt-1 mb-3 inline-flex min-h-11 items-center sm:hidden"
          aria-expanded={!folded}
          onClick={() => setFolded((was) => !was)}
          data-testid="genesis-fold"
        >
          {folded ? genesis.unfold : genesis.fold}
        </button>
        {!folded && (
          <>
            <h3 className="font-display text-lg font-semibold leading-snug text-paper" data-testid="genesis-question">
              {genesis.question}
            </h3>
            <p className="mt-3 text-base leading-relaxed text-ash" data-testid="genesis-body">
              {genesis.body}
            </p>
            <h4 className="hq-label mt-5 text-smoke">{genesis.themesTitle}</h4>
            <p className="mt-2 text-sm leading-relaxed text-paper" data-testid="genesis-themes">
              {genesis.themes}
            </p>
            <button type="button" className="hq-label hq-link mt-6 inline-flex min-h-11 items-center" onClick={close} data-autofocus="" data-testid="genesis-close">
              {genesis.close}
            </button>
          </>
        )}
      </div>
    </PanelShell>
  );
}
