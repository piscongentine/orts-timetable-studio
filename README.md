<p align="center"><img src="build/icon.png" width="128" alt="ORTS Timetable Studio"></p>

# ORTS Timetable Studio

A modern timetable editor for **Open Rails** and **ORTS INDIA** timetable mode (`.timetable-or`). It replaces the old Open Rails Timetable Editor, and in ORTS INDIA it opens from **Tools > Timetable Editor**.

**Download:** [ORTS-Timetable-Studio-Setup.exe](https://github.com/piscongentine/orts-timetable-studio/releases/latest/download/ORTS-Timetable-Studio-Setup.exe) (Windows 10/11, 64-bit)

## What it does

**New Timetable**
1. **Route:** pick a route. The track database is scanned with a live progress bar, and `ACTIVITIES\OpenRails` is created if it is missing.
2. **Path and consist:** searchable lists. The consist length is worked out from the real `.eng` / `.wag` sizes.
3. **Stoppages:** only the stations on the chosen path are offered, each with its platform length and a fit badge for your train. **Auto-recommend** picks every station whose platform is long enough.
4. **Timing:** type the times yourself, or use **Autofill**. Autofill runs the train over the real track in 25 m steps, using the line speed limits, the acceleration and braking of the train class (Vande Bharat, Rajdhani, Superfast, Express), a recovery margin and halt times by station size.
5. **Save** to the route's `ACTIVITIES\OpenRails` folder.

**Open Timetable**
- Shows every train in a matrix, with filters.
- **Edit Train:** change path, consist, start time and stops, or re-run Autofill.
- **Add New Train:** add a train, then preview the whole timetable before saving.
- Comments, `#dispose` and every cell you do not touch are saved exactly as they were. Each save makes a backup first.

**Also**
- **Past midnight:** times are understood across midnight. A 23:55 start with a 00:45 stop means the next day, marked **+1**. A time that goes backwards by mistake is caught before saving.
- **Shift whole train:** move a train earlier or later by any number of minutes.
- **Distance chart:** shows all stoppages along the path, in track km (what the sim drives) or real km (type real km for two or more stations and the rest are filled in).
- **Export:** a printable working-time-table PDF, a picture (PNG), or an Excel workbook.
- **Run in ORTS INDIA:** starts the timetable in the sim with the train you pick.

- **Origin arrival:** the first station can have an arrival time too (the train waits on the platform from that time). Autofill sets it to the start time.

Files stay fully compatible with Open Rails: same separator, encoding, BOM and line endings, and plain `HH:MM` times.

## Updates

In ORTS INDIA, a new version is offered by the tool updater in the launcher and installs itself. Otherwise download the setup again; it updates in place.

**1.0.1**
- The first station can have an arrival time.
- Buttons no longer squeeze into or cover text on smaller windows; Back to all timetables is also at the top.
- Fixed a stray "null" after times in the timetable matrix.

## Build from source

```
npm install
npx electron .                      # run
npx electron-builder --win nsis     # setup in dist\
```

Self-test: `electron . --shots=<folder> --route=<route folder> --path=<path id> [--size=1100x680]` runs a scripted tour and writes screenshots plus `report.json`.

## Licence

Free to use and share. See [LICENSE.txt](LICENSE.txt). Made by **Piscongentine**.
