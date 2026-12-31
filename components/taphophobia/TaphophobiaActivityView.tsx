'use client';

import type { CoreActivityNode } from '@/lib/core';
import { GenericActivityView } from '@/components/platform/GenericActivityView';
import { TaphophobiaBreathRing } from '@/components/platform/TaphophobiaBreathRing';
import { TaphophobiaPhone } from '@/components/platform/TaphophobiaPhone';
import { TaphophobiaNails } from '@/components/platform/TaphophobiaNails';
import { TaphophobiaRoulette } from '@/components/platform/TaphophobiaRoulette';
import { TaphophobiaWound } from '@/components/platform/TaphophobiaWound';
import { TaphophobiaPick } from '@/components/platform/TaphophobiaPick';

type Props = {
  node: CoreActivityNode;
  onAction: (action: string) => void;
  assetBase: string;
  assetVersion?: string;
};

export function TaphophobiaActivityView({ node, onAction, assetBase, assetVersion }: Props) {
  const { layout } = node;
  const breathMode = layout.stage?.kind === 'breath' && Boolean(layout.stopChance);
  const phoneMode = layout.stage?.kind === 'phone' && Boolean(layout.phone);
  const nailsMode = layout.stage?.kind === 'nails' && Boolean(layout.nails);
  const rouletteMode = layout.stage?.kind === 'roulette' && Boolean(layout.roulette);
  const woundMode = layout.stage?.kind === 'wound' && Boolean(layout.wound);
  const pickMode = layout.stage?.kind === 'pick' && Boolean(layout.pick);

  if (breathMode && layout.stopChance) {
    return (
      <TaphophobiaBreathRing
        chance={layout.stopChance.chance}
        hint={layout.stopChance.hint}
        title={layout.stage?.title ?? 'ДЫХАНИЕ'}
        detail={layout.stage?.detail ?? 'Вдох — задержка — выдох'}
        tutorial={Boolean(layout.stopChance.tutorial)}
        status={layout.status}
        log={layout.log}
        assetBase={assetBase}
        assetVersion={assetVersion}
        onAction={onAction}
      />
    );
  }
  if (pickMode && layout.pick) {
    return (
      <TaphophobiaPick
        pick={layout.pick}
        actions={layout.actions}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  if (woundMode && layout.wound) {
    return (
      <TaphophobiaWound
        wound={layout.wound}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  if (rouletteMode && layout.roulette) {
    return (
      <TaphophobiaRoulette
        roulette={layout.roulette}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  if (nailsMode && layout.nails) {
    return (
      <TaphophobiaNails
        nails={layout.nails}
        assetBase={assetBase}
        assetVersion={assetVersion}
        status={layout.status}
        log={layout.log}
        onAction={onAction}
      />
    );
  }
  const phoneStage = phoneMode && layout.phone ? (
    <TaphophobiaPhone
      phone={layout.phone}
      actions={layout.actions}
      assetBase={assetBase}
      title={layout.stage?.title ?? 'ТЕЛЕФОН'}
      detail={layout.stage?.detail}
      onAction={onAction}
    />
  ) : undefined;
  return (
    <GenericActivityView
      node={node}
      onAction={onAction}
      assetBase={assetBase}
      assetVersion={assetVersion}
      stage={phoneStage}
    />
  );
}
