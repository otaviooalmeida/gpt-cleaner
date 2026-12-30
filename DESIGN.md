---
name: GPT Cleaner
description: A dark-first date window for reviewing Library images.
colors:
  ink: "#101112"
  ink-bar: "#151617"
  ink-field: "#1e2022"
  ink-rule: "#2b2d30"
  ice: "#a7dbff"
  on-ice: "#0b2740"
  ice-hover: "#c4e7ff"
  snow: "#f2f3f4"
  mist: "#adb2b8"
  coral: "#ffaaa1"
  on-coral: "#451511"
  paper: "#ffffff"
  sky-bar: "#eff6fc"
  sky-field: "#f3f8fe"
  sky-rule: "#ccdeee"
  marine: "#085e99"
  navy: "#112b42"
  slate: "#45617b"
  brick: "#aa281e"
  brick-fill: "#ae2b21"
typography:
  title:
    fontFamily: "system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 650
    letterSpacing: "-0.4px"
  body:
    fontFamily: "system-ui, sans-serif"
    fontSize: "14px"
    lineHeight: 1.4
  label:
    fontFamily: "system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 400
rounded:
  thumbnail: "7px"
  control: "9px"
  panel: "16px"
spacing:
  gap: "12px"
  compact: "14px"
  inset: "22px"
components:
  button-primary:
    backgroundColor: "{colors.ice}"
    textColor: "{colors.on-ice}"
    rounded: "{rounded.control}"
    padding: "6px 10px"
  button-primary-hover:
    backgroundColor: "{colors.ice-hover}"
  button-primary-light:
    backgroundColor: "{colors.marine}"
    textColor: "{colors.paper}"
  button-permanent:
    textColor: "{colors.coral}"
    rounded: "{rounded.control}"
  button-confirm-permanent:
    backgroundColor: "{colors.coral}"
    textColor: "{colors.on-coral}"
    rounded: "{rounded.control}"
  preset:
    backgroundColor: "{colors.ink-field}"
    height: "42px"
    rounded: "{rounded.control}"
  date-window:
    textColor: "{colors.mist}"
    padding: "14px 0"
---

# Design System: GPT Cleaner

## Overview

**Creative North Star: "Date window"**

Put the dates in view before asking someone to remove images. Use the same header, theme control and action hierarchy in the popup and in the Library panel.

The date window connects the start and end of the filter. A filled endpoint marks a specified date. A hollow endpoint means there is no limit on that side.

**Key Characteristics:**
- Paired date boundaries with explicit text labels.
- Fixed thumbnail footprints and right-aligned dates.
- A separate permanent action with a distinct confirmation.

## Colors

Ink and ice carry the default theme. In daylight, paper and marine take over the same roles. The bar is slightly tinted in both themes. Use mist or slate for secondary text.

**The Coral Rule.** Reserve coral and its light-theme brick counterpart for permanent deletion and its warning.

## Typography

System UI keeps file names familiar across platforms. Use tabular digits for counts, dates and times. Use one heading per surface. The title is 17px, file names are 14px, dates are 13px and metadata is 12px.

## Layout

The toolbar popup is 360px wide. The preview is anchored 16px from the top right, up to 440px wide, with 22px horizontal insets. At 420px or narrower, use 8px outside and 14px inside. Stack date inputs below labels. At heights up to 600px, reduce vertical padding. Let the list scroll first, then the entire panel when needed.

## Elevation & Depth

Only the floating preview uses a shadow (`0 12px 42px #030d2038`). Separate rows with space and bars with thin rules.

## Shapes

Round the panel by 16px, controls by 9px, and 46px image frames by 7px. Use consistent 18px stroke icons. The brand mark is a white sweeping brush with two gold glints on teal, independent of any particular file type. `store/icon.svg` is the source for the header in `extension/ui.js` and the `extension/icons/` PNGs. Use the full canvas at toolbar sizes; center a 96px mark on the transparent 128px store canvas.

## Components

- **Header:** Name and brand on the left, theme toggle and optional close on the right. The icon shows the theme available on click.
- **Date window:** A native preset select above a disclosure. Open the linked dates to edit second-precision inputs. Reveal once over 180ms unless reduced motion is requested.
- **File list:** Align images, file names and dates in three columns. Reveal times when the date window opens. Wrap long names and retain the thumbnail area on loading errors.
- **Actions:** Give the primary action at least 42px height. Use a tinted hover, a 2px offset focus outline and muted disabled controls. Use text for permanent deletion until confirmation; focus Cancel first.

## Do's and Don'ts

### Do:
- Do keep filter boundaries and the eligible count visible before confirmation.
- Do name the next theme in the toggle’s accessible label.

### Don't:
- Don't display request rates, slot counts or other developer diagnostics.
- Don't use a destructive fill for the initial permanent deletion action.
