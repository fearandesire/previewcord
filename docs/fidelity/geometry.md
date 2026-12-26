# Geometry results

Source: jamie5w/discord-ui-mcp at `0bb9e808db7652718e45fca2f9dad9884723cc90`. Its expected rectangles were measured from the live Discord web client; this is not previewcord's own capture.

Conditions: Ash theme and 1264 px message list, en-GB, UTC, gg sans. This run matched the theme, width, UTC clock and cached gg sans/gg mono fonts. Messages are drawn in en-GB, as the source is. Modal upload hints are 10 MB in previewcord rather than the source's 20 MB. Rectangle error is the largest absolute difference among x, y, width and height; the bar is 0.55 px.

| Cases | Rectangles compared | Passed | Failed over 0.55 px | Excluded | Missing targets | Worst error px | Median error px |
| ----: | ------------------: | -----: | ------------------: | -------: | --------------: | -------------: | --------------: |
|    37 |                 280 |    269 |                  11 |       36 |               0 |          32.00 |            0.00 |

## Per fixture

| Fixture                    | Kind    | Compared | Excluded | Missing | Failed | Worst error px | Median error px |
| -------------------------- | ------- | -------: | -------: | ------: | -----: | -------------: | --------------: |
| 01-markdown                | message |       18 |        2 |       0 |      0 |           0.05 |            0.05 |
| 02-emoji-only              | message |        3 |        0 |       0 |      0 |           0.00 |            0.00 |
| 03-embed-full              | message |       16 |        0 |       0 |      0 |           0.05 |            0.02 |
| 04-embed-simple            | message |        2 |        0 |       0 |      0 |           0.04 |            0.03 |
| 05-embed-gallery           | message |        2 |        0 |       0 |      0 |           0.04 |            0.03 |
| 06-buttons                 | message |        9 |        0 |       0 |      0 |           0.05 |            0.04 |
| 07-selects                 | message |        8 |        0 |       0 |      0 |           0.02 |            0.00 |
| 08-v2-showcase             | message |       16 |        0 |       0 |      0 |           0.05 |            0.00 |
| 11-attachments             | message |        4 |        6 |       0 |      0 |           0.49 |            0.38 |
| 12-v2-files                | message |        6 |        0 |       0 |      0 |           0.50 |            0.05 |
| 13-file-attachment         | message |        3 |        0 |       0 |      1 |          32.00 |            0.00 |
| 14-role-mention            | message |        2 |        0 |       0 |      0 |           0.03 |            0.01 |
| 16-role-quiet              | message |        3 |        0 |       0 |      0 |           0.04 |            0.02 |
| 17-interaction-public      | message |        1 |        8 |       0 |      0 |           0.00 |            0.00 |
| 18-ephemeral               | message |        2 |        3 |       0 |      0 |           0.03 |            0.02 |
| 19-ephemeral-v2            | message |        2 |        2 |       0 |      0 |           0.05 |            0.05 |
| 20-ephemeral-mention       | message |        1 |        1 |       0 |      0 |           0.00 |            0.00 |
| 21-selects-no-placeholder  | message |        8 |        0 |       0 |      0 |           0.03 |            0.00 |
| 22-selects-defaults        | message |       11 |        0 |       0 |      0 |           0.04 |            0.00 |
| 23-selects-pills           | message |       15 |        0 |       0 |      0 |           0.04 |            0.00 |
| 24-spoiler-attachments     | message |        7 |        0 |       0 |      0 |           0.38 |            0.38 |
| 25-spoiler-gallery         | message |        3 |        0 |       0 |      0 |           0.01 |            0.00 |
| 26-v2-spoilers             | message |       13 |        0 |       0 |      0 |           0.34 |            0.02 |
| 27-overflow-menu           | message |        5 |        0 |       0 |      0 |           0.05 |            0.02 |
| 28-collapsible             | message |       11 |        0 |       0 |      0 |           0.25 |            0.00 |
| 29-thumbnail-sizes         | message |        6 |        0 |       0 |      0 |           0.41 |            0.41 |
| 30-collapsible-media       | message |       19 |        0 |       0 |      8 |           0.63 |            0.42 |
| 06-color-picker            | modal   |       14 |        0 |       0 |      0 |           0.00 |            0.00 |
| 01-text-inputs             | modal   |        7 |        4 |       0 |      0 |           0.00 |            0.00 |
| 01-text-inputs with errors | modal   |        4 |        0 |       0 |      0 |           0.03 |            0.01 |
| 02-selects                 | modal   |       13 |        7 |       0 |      0 |           0.02 |            0.00 |
| 03-choices                 | modal   |       16 |        0 |       0 |      1 |           1.91 |            0.00 |
| 04-variants                | modal   |       14 |        3 |       0 |      1 |           1.94 |            0.00 |
| 05-checks                  | modal   |       13 |        0 |       0 |      0 |           0.04 |            0.00 |
| paragraph, 4 lines         | modal   |        1 |        0 |       0 |      0 |           0.00 |            0.00 |
| paragraph, 6 lines         | modal   |        1 |        0 |       0 |      0 |           0.00 |            0.00 |
| paragraph, 12 lines        | modal   |        1 |        0 |       0 |      0 |           0.00 |            0.00 |

## Rows over the 0.55 px bar

| Fixture              | Source row             | Error px |   Δx |   Δy | Δwidth | Δheight | Expected                           | Actual                             |
| -------------------- | ---------------------- | -------: | ---: | ---: | -----: | ------: | ---------------------------------- | ---------------------------------- |
| 13-file-attachment   | `.file-size[0]`        |    32.00 | 0.00 | 0.00 |  32.00 |    0.00 | `[127.00, 51.00, 360.00, 16.00]`   | `[127.00, 51.00, 328.00, 16.00]`   |
| 30-collapsible-media | `<li>[0]`              |     0.63 | 0.00 | 0.00 |   0.00 |    0.63 | `[0.00, 0.00, 1264.00, 1691.00]`   | `[0.00, 0.00, 1264.00, 1690.38]`   |
| 30-collapsible-media | `.v2-collapsible[0]`   |     0.63 | 0.00 | 0.00 |   0.00 |    0.63 | `[72.00, 4.00, 600.00, 1515.00]`   | `[72.00, 4.00, 600.00, 1514.38]`   |
| 30-collapsible-media | `.collapsible-item[2]` |     0.63 | 0.00 | 0.00 |   0.00 |    0.63 | `[89.00, 1055.00, 566.00, 447.00]` | `[89.00, 1055.00, 566.00, 446.38]` |
| 30-collapsible-media | `.collapsible-body[2]` |     0.63 | 0.00 | 0.00 |   0.00 |    0.63 | `[89.00, 1081.00, 566.00, 421.00]` | `[89.00, 1081.00, 566.00, 420.38]` |
| 30-collapsible-media | `.v2-container[0]`     |     0.63 | 0.00 | 0.63 |   0.00 |    0.00 | `[72.00, 1527.00, 600.00, 160.00]` | `[72.00, 1526.38, 600.00, 160.00]` |
| 30-collapsible-media | `.v2-thumbnail[0]`     |     0.63 | 0.00 | 0.63 |   0.00 |    0.00 | `[595.00, 1570.00, 60.00, 60.00]`  | `[595.00, 1569.38, 60.00, 60.00]`  |
| 30-collapsible-media | `.spoiler-warning[0]`  |     0.63 | 0.01 | 0.63 |   0.01 |    0.00 | `[581.60, 1584.50, 86.80, 31.00]`  | `[581.59, 1583.88, 86.81, 31.00]`  |
| 30-collapsible-media | `.button.overflow[0]`  |     0.63 | 0.00 | 0.63 |   0.00 |    0.00 | `[157.00, 1638.00, 32.00, 32.00]`  | `[157.00, 1637.38, 32.00, 32.00]`  |
| 03-choices           | `.m-upload-hint[0]`    |     1.91 | 1.00 | 0.00 |   1.91 |    0.00 | `[155.30, 769.50, 169.30, 16.00]`  | `[156.30, 769.50, 167.39, 16.00]`  |
| 04-variants          | `.m-upload-hint[0]`    |     1.94 | 0.96 | 0.00 |   1.94 |    0.00 | `[172.60, 674.00, 134.80, 16.00]`  | `[173.56, 674.00, 132.86, 16.00]`  |

## Missing mapped targets

| Fixture | Source row | Target |
| ------- | ---------- | ------ |
