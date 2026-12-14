# Config-first short video renderer

`render_short.py` renders 9:16 vertical videos from JSON config. You change the
content config, not the renderer code.

## Usage

```bat
python tools\video_render\render_short.py --config tools\video_render\configs\sample_8s.json --out C:\Users\admin\Downloads\mathbits_sample_8s.mp4
```

The renderer writes a silent 1080x1920, 30fps H.264 MP4. Add music/voiceover in
TikTok/editing after export.

## Config

Required top-level fields:

- `duration`: total seconds
- `fps`: frame rate (30 recommended)
- `scenes`: list of `{start, end, type, ...}`

Scene types:

- `hook`: `label`, `title`, `highlight`, `sub`, `note`
- `equation`: `label`, `title`, `value`, `visual` (`globe` or `none`), `caption`, `result`, `sub`
- `text`: `label`, `title`, `lines` (array), `visual` (`ruler`, `gps`, `moon`, or omitted), `note`
- `cta`: `title`, `sub`, `note`

Optional top-level: `header_brand`, `header_meta`, `accent`, `yellow`, `soft`,
`bg`, `bg_top`, `bg_bottom`.

## Workflow

1. Write/brief the content.
2. Create/edit a JSON config with scenes and timing.
3. Render with the command above.
4. Check duration/resolution; sample-check text before upload.
5. Add music/voiceover in TikTok/editor if needed.

Do not edit `render_short.py` for a new text/duration/scene change unless a new
visual component is truly needed.

## Current sample

`configs/sample_8s.json` renders the light-speed hook + calculation. The renderer
was tested with that config. For longer videos, keep one idea per scene and add
scenes; the renderer handles timing from the config.
