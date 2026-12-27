# Folio 的纸艺插画

三张透明插画由内置 ImageGen 生成，使用蓝色纸层、暖白纸张和橙色细节。后两张以山谷文件夹为风格参考。项目将成品转成带透明通道的 WebP，随应用内嵌，无需运行时访问图片服务。

纸飞机由 [PaperFlight.tsx](../src/components/PaperFlight.tsx) 使用 SVG 和四个折面绘制。沿曲线前进时，机翼随翻滚角度改变遮挡顺序。飞行约 2.55 秒，结束后停止计算。启用「减少动态效果」时直接显示终点。

[新版图标](../src/assets/folio-mark.svg)延续旧图标的三道笔画，加入文件夹和橙色书签。在 Windows 上运行 `npm run assets:windows`，可重建多尺寸的 `installer/Folio.ico` 与安装向导图片。旧图标 `Mark.ico` 保留备查。

## 打开的山谷文件夹

[alpine-folder.webp](../src/assets/alpine-folder.webp)

```text
Use case: stylized-concept. Asset type: a single exquisite 3D paper-craft diorama, an isolated transparent cutout for the welcome screen of a polished desktop app about annotating folders. Generate a square transparent image, not an interface.
Subject: an open tactile periwinkle-blue / cornflower-to-royal BLUE manila file folder holding a tiny Alpine landscape made entirely of layered paper, like an intricate designer pop-up book. Its wide simple smooth blue front flap, clean with softly rounded corners, curves outward and covers the bottom 37% of the sculpture. There is a tiny centered minimalist inset pair of short parallel off-white strokes like an engraved note mark, absolutely no text. A slightly darker vivid blue tabbed file-folder back rises behind. Between the covers are overlapping ivory sheets and a spectacular little dimensional mountain valley bursting upward out of the folder. A tall sharp snowcapped folded ivory mountain slightly to right, a smaller one to the left, blue shadow facets, a few layers of rolling pale cornflower, indigo and ultramarine hills and tiny layered folded pine trees, a tiny vivid vermilion-orange pitched-roof cabin, and a round flat warm tangerine-orange paper sun peeking from behind the nearest peak on the left. A couple of soft sculptural white paper clouds in the upper corners close to the mountains. Strong, bold, instantly recognizable folder silhouette. No aircraft or birds, a real moving paper airplane will be added separately.
Composition: large, centered single object. Landscape-proportioned object width to height ~1.25. Seen at a flattering slight three-quarter angle from above and the right, primarily front-facing. Big, perfectly legible forms. The folder rests on its bottom, not flying. About 8% clear padding on every side. The whole scene is self-contained within the folder, no ground plane. No rectangular background.
Art direction: award-winning high end handcrafted editorial paper art, beautifully art directed tech product render, very fine tactile fiber grain on thick colored paper, carefully folded edges, generous air between layers, gentle studio key from upper left, exquisite natural ambient occlusion, subtly soft pools of contact shadows where layers overlap. Crisp silhouette and tasteful modern styling. Restrained palette of rich luminous saturated azure and cobalt, paper whites and just two tiny warm orange touches. Joyful, serene and sophisticated. Avoid glossy plastic, cartoon outlines, characters, realistic landscapes, text, words, letters, logos, watermarks, people, interface elements, extraneous clutter, stray decorations or extra objects outside the silhouette. True alpha.
```

## 首页文件夹

[folio.webp](../src/assets/folio.webp)

```text
Use case: stylized-concept. Asset type: a clean isolated cutout, the app's main EMPTY FOLDER symbol. Use Image 1 as a style reference. Design a sibling object in the same exquisite tactile paper-craft technique and royal blue palette. It should be extremely simple and iconic. Remove the entire Alpine landscape and all decorations. What remains is a single beautiful three-dimensional open, vivid saturated cornflower-to-royal BLUE manila file folder, viewed slightly from the right and above. Tab at rear left. The front flap has rounded corners, with two short raised parallel warm white horizontal strokes in the middle, exactly like the reference but the second line a little shorter than the first. Inside are just two blank ivory file cards with rounded corners, one tilted slightly to the left and one upright a little higher, with one small bright tangerine-orange bookmark ribbon with V-cut tail neatly clipped over its top right edge. NO mountain, NO trees, NO other objects, NO scenery, NO sky, NO text, NO lettering, NO pattern and NO interface. Just the folder icon with cards and ribbon, legible as a beautiful app icon at small sizes.
Bold, instantly recognizable opaque silhouette, centered single object with 7 percent transparent padding at edges. Wide object proportions about 1.25:1. Lighting from upper left. Studio product rendering of cut and folded cardstock with very fine paper grain, crisp edge highlights and delicate soft shadows BETWEEN layers. Saturated deep blue on back flap. Bright cobalt blue on front flap. No plastic, no glass, no outlines. No drop shadow outside the object, no platform. Background must be fully transparent.
```

## 山谷背景

[valley.webp](../src/assets/valley.webp)

```text
Use case: stylized-concept.
Image 1 is a STYLE REFERENCE ONLY for a new original scene, the same exquisite handcrafted folded-paper art direction. Extract the Alpine world visually from inside the folder and make it an uninterrupted, EXTRA WIDE 3:1 panoramic Alpine landscape cutout, a theatrical foreground border at the BOTTOM of a software welcome screen. No folder and no stacked documents. Transparent sky, transparent background (true alpha).
Think a luxurious paper theater. The entire skyline of mountains is a highly asymmetric U shape, rising at both FAR SIDE EDGES of the picture. The leftmost 20% contains a tall group of jagged folded snow-capped ivory peaks and faded misty blue foothills, at the rightmost edge a lower group of pale blue snowy peaks behind a lush indigo-blue, fir-tree-covered hillside. A tiny white cottage with a vermilion-orange folded pitched roof nestled in the trees on the right side, one or two very small warm orange trees as accents. A serene narrow icy blue lake snakes off into the distance in the middle of the valley. Layers of lighter powder blue then rich deep blue and ultramarine overlapping curved paper-cut hills with detailed tiny folded blue pine forests framing the view, just as in the reference, with delicate short soft shadows. Keep the valley CENTER VERY LOW and bright as an opening for future content, just a hint of scenery at the bottom edge through the middle half. The whole top central area MUST be EMPTY transparent sky, not blue sky. Cutout mountains begin only at sides.
Composition: the landscape runs off the left, bottom and right edges FULL BLEED, so it can be anchored to the entire bottom edge of a window. The only transparent area is the sky above the mountains. Wide aspect ratio as close to 3:1 as possible. No floating scene, no platform, no bottom border, no rectangular background. Controlled lighting, gentle serene rhythm, very fine textured cardstock paper grain.
Absolutely NO folder, NO app UI or text, NO clouds, no sun, no birds, no aircraft, no people, no decorative extras, no books, no artist signature.
```
