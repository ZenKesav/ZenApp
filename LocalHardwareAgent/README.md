# ZenMeter Local Hardware Agent (for Operator PCs: System 2–7)

This lightweight background service lets Chrome on any operator PC (`System 2`, `System 3`, ..., `System 7`) read **exact Windows Device Manager `Ports (COM & LPT)` names** and connect directly to Optical & Laser COM ports **without any Chrome Web Serial popup**.

## Key Features
- **Exact Device Manager Names**: Displays `USB Serial Port (COM3)`, `Communications Port (COM1)`, etc. directly in Stage 09's Optical & Laser dropdowns.
- **No Chrome Permission Popup**: Connects directly without `navigator.serial.requestPort()`.
- **Survives Page Reload (F5)**: The background agent holds the COM port open, so reloading Chrome does not disconnect your Optical or Laser port.
- **Instant Unplug Detection**: If a USB cable is unplugged or removed from Device Manager, the agent immediately disconnects it in the UI and **does not auto-connect** to another port.

## Setup on Each Operator PC (System 2, 3, 4, 5, 6, 7)
1. Copy the `LocalHardwareAgent` folder to the operator PC (e.g., `C:\ZenMeter\LocalHardwareAgent`).
2. Make sure [Node.js](https://nodejs.org/) (v18+) is installed on that PC.
3. Double-click `start-agent.bat` (the first run installs `serialport` and `ws`, then starts on `http://127.0.0.1:4199`).
4. Open `http://192.168.20.17:3030` in Chrome on that PC — Stage 09 will automatically detect the Local Hardware Agent!

> **Optional Auto-Start**: To start automatically when Windows boots, create a shortcut to `start-agent.bat` inside `shell:startup` (`Win + R` -> `shell:startup`).
