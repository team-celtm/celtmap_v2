---
name: Neo-Editorial Academy
colors:
  surface: '#f9f9ff'
  surface-dim: '#d9d9df'
  surface-bright: '#f9f9ff'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f3f9'
  surface-container: '#ededf3'
  surface-container-high: '#e8e8ed'
  surface-container-highest: '#e2e2e8'
  on-surface: '#1a1c20'
  on-surface-variant: '#584140'
  inverse-surface: '#2f3035'
  inverse-on-surface: '#f0f0f6'
  outline: '#8c706f'
  outline-variant: '#e0bfbd'
  surface-tint: '#ae2f34'
  primary: '#ae2f34'
  on-primary: '#ffffff'
  primary-container: '#ff6b6b'
  on-primary-container: '#6d0010'
  inverse-primary: '#ffb3b0'
  secondary: '#4648d4'
  on-secondary: '#ffffff'
  secondary-container: '#6063ee'
  on-secondary-container: '#fffbff'
  tertiary: '#0053db'
  on-tertiary: '#ffffff'
  tertiary-container: '#7397ff'
  on-tertiary-container: '#002c7e'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#ffdad8'
  primary-fixed-dim: '#ffb3b0'
  on-primary-fixed: '#410006'
  on-primary-fixed-variant: '#8c1520'
  secondary-fixed: '#e1e0ff'
  secondary-fixed-dim: '#c0c1ff'
  on-secondary-fixed: '#07006c'
  on-secondary-fixed-variant: '#2f2ebe'
  tertiary-fixed: '#dbe1ff'
  tertiary-fixed-dim: '#b4c5ff'
  on-tertiary-fixed: '#00174b'
  on-tertiary-fixed-variant: '#003ea8'
  background: '#f9f9ff'
  on-background: '#1a1c20'
  surface-variant: '#e2e2e8'
typography:
  display-hero:
    fontFamily: Space Grotesk
    fontSize: 56px
    fontWeight: '700'
    lineHeight: 64px
    letterSpacing: -0.03em
  display-hero-mobile:
    fontFamily: Space Grotesk
    fontSize: 36px
    fontWeight: '700'
    lineHeight: 44px
    letterSpacing: -0.02em
  headline-xl:
    fontFamily: Space Grotesk
    fontSize: 40px
    fontWeight: '600'
    lineHeight: 48px
    letterSpacing: -0.02em
  headline-xl-mobile:
    fontFamily: Space Grotesk
    fontSize: 28px
    fontWeight: '600'
    lineHeight: 36px
    letterSpacing: -0.01em
  headline-lg:
    fontFamily: Space Grotesk
    fontSize: 32px
    fontWeight: '600'
    lineHeight: 40px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Space Grotesk
    fontSize: 24px
    fontWeight: '600'
    lineHeight: 32px
    letterSpacing: -0.01em
  headline-sm:
    fontFamily: Space Grotesk
    fontSize: 20px
    fontWeight: '600'
    lineHeight: 28px
    letterSpacing: 0em
  body-lg:
    fontFamily: Hanken Grotesk
    fontSize: 18px
    fontWeight: '400'
    lineHeight: 28px
  body-md:
    fontFamily: Hanken Grotesk
    fontSize: 15px
    fontWeight: '400'
    lineHeight: 24px
  body-sm:
    fontFamily: Hanken Grotesk
    fontSize: 13px
    fontWeight: '400'
    lineHeight: 20px
  label-caps:
    fontFamily: Space Grotesk
    fontSize: 12px
    fontWeight: '700'
    lineHeight: 16px
    letterSpacing: 0.08em
  metric-mono:
    fontFamily: Space Grotesk
    fontSize: 24px
    fontWeight: '700'
    lineHeight: 28px
    letterSpacing: -0.02em
rounded:
  sm: 0.5rem
  DEFAULT: 1rem
  md: 1.5rem
  lg: 2rem
  xl: 3rem
  full: 9999px
spacing:
  gutter: 1.25rem
  gutter-mobile: 0.75rem
  margin: 2rem
  margin-mobile: 1rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 1rem
  space-lg: 1.5rem
  space-xl: 2.25rem
---

## Brand & Style

This design system establishes a high-energy, intellectually rigorous digital workspace engineered for higher education students. Rather than relying on infantile gamification or dry institutional conservatism, the aesthetic fuses contemporary editorial layout sensibilities with technical precision. It speaks directly to ambitious university students who value autonomy, velocity, and visual clarity.

The visual direction draws from high-contrast editorial layouts and modular bento mechanics:
- **Neo-Editorial Structure:** Confident, structural typographic hierarchies paired with tactile data containers.
- **Controlled Hyper-Accents:** Saturated hero cards (coral, electric cobalt, mint, violet) punctuate a calming, warm parchment base.
- **Refined Materiality:** Crisp boundary lines, high-legibility typographic contrasts, and smooth, oversized continuous pill geometries create a modern software feel.

## Colors

The system uses a strict **60 / 30 / 10** chromatic distribution model to balance visual excitement with prolonged academic focus:

- **60% Foundation Canvas:** Warm architectural neutrals (`#FAF9F6` base canvas, `#F4F3EF` for secondary grouping planes, and `#FFFFFF` for pristine reading surfaces).
- **30% Structure & Text:** Ink black (`#111317`) for authoritative editorial headlines, paired with Slate (`#64748B`) for structural metadata, lines, and secondary copy.
- **10% Expressive Energy Blocks:** Full-bleed saturated accent containers driven by Coral (`#FF6B6B`), balanced with Electric Violet (`#6366F1`), Cobalt Blue (`#2563EB`), Vivid Cyan (`#06B6D4`), and Crisp Lime (`#84CC16`).

Contrast rules strictly mandate deep Ink (`#111317`) or ultra-dense navy text across all vibrant color blocks to guarantee WCAG AAA contrast and avoid low-legibility white-on-bright treatments.

## Typography

The type system builds rhythmic tension between mechanical precision and modern utilitarian readability:

- **Headings & Data Anchors (`Space Grotesk`):** Engineered, tech-forward, and authoritative. Display sizes use tight tracking (`-0.02em` to `-0.03em`) to mimic poster design, while category tags and structural labels leverage bold, uppercase styling.
- **Reading Body (`Hanken Grotesk`):** A clean sans serif chosen for sustained academic study, delivering neutral text rendering across dense syllabus content, notes, and task modules.
- **Metrics & Indicators:** Prominent statistics utilize `Space Grotesk` in medium or heavy weights to preserve monoline numeric balance in dashboard widgets.

## Layout & Spacing

Layouts are organized using an asymmetric modular bento grid:

- **Grid Architecture:** Desktop views utilize a 12-column layout with 20px (`1.25rem`) gutters and a minimum 32px (`2rem`) page margin. On mobile, the system collapses into a single-column or 2-column compact stream with 12px (`0.75rem`) gutters.
- **Asymmetric Bento Stacking:** Modules follow distinct hierarchical spans:
  - **Key Metric Hero Cards:** 6 to 8 columns wide, highlighting active priorities with vibrant full-bleed backgrounds.
  - **Secondary Tool Cards:** 3 to 4 columns wide, housing progress analytics, schedules, or quick actions.
  - **Compact Glance Widgets:** 2 to 3 columns wide, showing status pills, timer indicators, or mini-gauges.
- **Internal Component Spacing:** Component interiors preserve airy internal breathing room: 24px (`1.5rem`) on primary bento tiles, stepping down to 16px (`1rem`) on nested elements.

## Elevation & Depth

Visual hierarchy avoids generic drop shadows, relying instead on clean tonal layers, crisp structural boundaries, and high chromatic contrast:

- **Tonal Layers:** The interface stacks clean planes: the canvas (`#FAF9F6`), structural groupings (`#F4F3EF`), and isolated bento blocks (`#FFFFFF` or solid vibrant accents).
- **Hairline Outlines:** All neutral cards feature a crisp `1px` boundary (`rgba(17, 19, 23, 0.08)`), maintaining clear structural definition on light backgrounds.
- **Ambient Floor Tinting:** Floating modals and focused action buttons utilize a soft, directional floor shadow tinted slightly with the neutral base (`0 12px 32px -4px rgba(17, 19, 23, 0.06)`).
- **Vibrant Accent Surfaces:** Saturated hero cards do not use shadows; their physical presence is communicated purely through vibrant, full-bleed surface color.

## Shapes

The interface embraces a distinctive pill-shaped geometry system:

- **Bento Containers:** Primary modules use generous 24px–32px radii, establishing a soft, tactile presence that balances technical typography.
- **Interactive Controls:** Buttons, chips, filter tabs, and search fields employ full continuous pill geometries (`rounded-full` / 9999px).
- **Internal Sub-Modules:** Nested child elements within cards use 16px (`1rem`) radii, preserving geometric harmony between outer and inner borders.

## Components

### Buttons
- **Primary Action:** Solid Coral (`#FF6B6B`) background with deep Ink (`#111317`) label, fully rounded (`rounded-full`), padded `12px 24px`. On hover, surface lightens subtly (`#FF8E72`) with an upward shift of `1px`.
- **Secondary Action:** Ghost pill with a `1.5px` border in `#111317`, transparent center, and bold `Space Grotesk` text.
- **Floating Icon Buttons:** Perfectly circular (44px × 44px) with high-contrast glyphs, frequently placed in upper-right card corners for fast external navigation.

### Bento Content Cards
- **Saturated Feature Card:** Full-bleed background in Primary Coral (`#FF6B6B`) or Cobalt (`#2563EB`). All internal copy, progress bars, and icon frames adopt high-contrast Ink or dark tinted frames.
- **Editorial Utility Card:** Crisp neutral white canvas with 1px border. Houses structured data tables, linear timelines, or modular metric readouts.

### Chips & Filter Pills
- Fully rounded pills displaying uppercase `label-caps` (`12px`, tracked). Unselected state sits in `#F4F3EF` with slate text; active state snaps to dark `#111317` with warm white copy.

### Form Inputs & Search Fields
- 48px height, continuous pill curvature, subtle background tint (`#F4F3EF`), and a persistent inset search icon. Active focus transitions to a crisp `1.5px` solid `#111317` ring.

### Data Visualizations & Progress Bars
- **Bar & Radial Gauges:** Thick stroke weights (8px to 14px) with rounded ends. Progress channels use low-opacity tinted tracks of their parent accent color to keep data integrated with the card surface.
- **Badges & Micro-Metrics:** Rendered in `Space Grotesk` bold uppercase with pill containment, highlighting percentages, deadlines, and grade indicators.