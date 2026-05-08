"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, Play, Square } from "lucide-react";

type ScanResult = {
  text: string;
};

type LookupState =
  | { status: "idle" }
  | { status: "checking"; studentId: string }
  | { status: "admitted"; studentId: string }
  | { status: "duplicate"; studentId: string }
  | { status: "missing"; studentId: string }
  | { status: "error"; message: string };

type CameraDevice = {
  deviceId: string;
  label: string;
};

type ScannerControls = {
  stop: () => void;
};

type BarcodeResult = {
  getText: () => string;
};

type BarcodeReader = {
  decodeFromVideoDevice: (
    deviceId: string | undefined,
    videoElement: HTMLVideoElement,
    callback: (result: BarcodeResult | undefined, error: unknown) => void
  ) => Promise<ScannerControls>;
};

export function BarcodeTester() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<ScannerControls | null>(null);
  const readerRef = useRef<BarcodeReader | null>(null);
  const lastScanRef = useRef<{ text: string; scannedAt: number } | null>(null);
  const [devices, setDevices] = useState<CameraDevice[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [status, setStatus] = useState("尚未啟動相機");
  const [latest, setLatest] = useState<ScanResult | null>(null);
  const [lookup, setLookup] = useState<LookupState>({ status: "idle" });
  const [enteredIds, setEnteredIds] = useState<string[]>([]);

  useEffect(() => {
    const storedIds = window.localStorage.getItem("teacher-banquet-entered-ids");

    if (storedIds) {
      try {
        setEnteredIds(JSON.parse(storedIds) as string[]);
      } catch {
        window.localStorage.removeItem("teacher-banquet-entered-ids");
      }
    }

    return () => stopScanner();
  }, []);

  async function ensureReader() {
    if (readerRef.current) {
      return readerRef.current;
    }

    const { BrowserMultiFormatReader } = await import("@zxing/browser");
    const reader = new BrowserMultiFormatReader() as BarcodeReader;
    readerRef.current = reader;
    setIsReady(true);
    return reader;
  }

  async function loadCameras() {
    try {
      await ensureReader();
      const { BrowserCodeReader } = await import("@zxing/browser");
      const videoDevices = await BrowserCodeReader.listVideoInputDevices();
      const cameraDevices = videoDevices.map((device) => ({
        deviceId: device.deviceId,
        label: device.label
      }));
      setDevices(cameraDevices);

      const backCamera = cameraDevices.find((device) => /back|rear|environment|後/i.test(device.label));
      const preferredDevice = backCamera ?? cameraDevices[0];

      if (preferredDevice) {
        setSelectedDeviceId(preferredDevice.deviceId);
        setStatus("已取得相機，請按開始掃描");
      } else {
        setStatus("找不到可用相機，請確認瀏覽器權限");
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "無法取得相機權限");
    }
  }

  async function startScanner() {
    if (!videoRef.current) {
      return;
    }

    stopScanner();
    setStatus("啟動相機中...");

    try {
      const reader = await ensureReader();
      const deviceId = selectedDeviceId || undefined;
      const controls = await reader.decodeFromVideoDevice(deviceId, videoRef.current, (result, error) => {
        if (result) {
          recordResult({
            text: result.getText()
          });
          setStatus("已掃描到 barcode");
        } else if (error && isScanning) {
          setStatus("掃描中，請將學生證條碼放在框線內");
        }
      });

      controlsRef.current = controls;
      setIsScanning(true);
      setStatus("掃描中，請把學生證條碼對準框線");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "相機啟動失敗");
      setIsScanning(false);
    }
  }

  function stopScanner() {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setIsScanning(false);
  }

  function recordResult(result: ScanResult) {
    const now = Date.now();
    const lastScan = lastScanRef.current;

    if (lastScan?.text === result.text && now - lastScan.scannedAt < 2500) {
      return;
    }

    lastScanRef.current = { text: result.text, scannedAt: now };
    void checkStudent(result.text);

    setLatest((previous) => {
      if (previous?.text === result.text) {
        return previous;
      }

      return result;
    });
  }

  async function checkStudent(studentId: string) {
    setLookup({ status: "checking", studentId });

    try {
      const response = await fetch(`/api/check-student?id=${encodeURIComponent(studentId)}`);
      const data = (await response.json()) as { exists?: boolean; error?: string };

      if (!response.ok) {
        setLookup({ status: "error", message: data.error ?? "查詢失敗" });
        return;
      }

      if (!data.exists) {
        setLookup({ status: "missing", studentId });
        return;
      }

      setEnteredIds((currentIds) => {
        if (currentIds.includes(studentId)) {
          setLookup({ status: "duplicate", studentId });
          return currentIds;
        }

        const nextIds = [...currentIds, studentId];
        window.localStorage.setItem("teacher-banquet-entered-ids", JSON.stringify(nextIds));
        setLookup({ status: "admitted", studentId });
        return nextIds;
      });
    } catch {
      setLookup({ status: "error", message: "無法連線查詢資料" });
    }
  }

  return (
    <main className="scanner-shell">
      <section className="scanner-header">
        <div>
          <p className="eyebrow">謝師宴</p>
          <h1>入場檢測系統</h1>
        </div>
        <div className="entry-count">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>已入場</span>
          <strong>{enteredIds.length}</strong>
        </div>
      </section>

      <section className="scanner-workspace">
        <div className="camera-panel">
          <div className="video-frame">
            <video ref={videoRef} muted playsInline />
            <div className="scan-window" />
          </div>

          <div className="controls">
            <button className="secondary-button" onClick={loadCameras}>
              <Camera size={18} aria-hidden="true" />
              取得相機
            </button>
            <button className="primary-button" onClick={startScanner} disabled={!isReady && devices.length === 0}>
              <Play size={18} aria-hidden="true" />
              開始掃描
            </button>
            <button className="secondary-button" onClick={stopScanner}>
              <Square size={18} aria-hidden="true" />
              停止
            </button>
          </div>

          <label className="field">
            <span>相機</span>
            <select value={selectedDeviceId} onChange={(event) => setSelectedDeviceId(event.target.value)}>
              {devices.length === 0 ? <option value="">尚未取得相機</option> : null}
              {devices.map((device, index) => (
                <option key={device.deviceId} value={device.deviceId}>
                  {device.label || `Camera ${index + 1}`}
                </option>
              ))}
            </select>
          </label>

          <p className="status-line">{status}</p>
        </div>

        <aside className="result-panel">
          <div>
            <p className="eyebrow">掃描結果</p>
            <h2>原始內容</h2>
          </div>

          <div className="result-box">
            <strong>{latest?.text ?? "等待掃描"}</strong>
          </div>

          <div className={`lookup-status lookup-${lookup.status}`}>
            {lookup.status === "idle" ? "掃描後會自動比對 Google Sheet" : null}
            {lookup.status === "checking" ? `正在查詢 ${lookup.studentId}` : null}
            {lookup.status === "admitted" ? "入場成功" : null}
            {lookup.status === "duplicate" ? "此學號已入場" : null}
            {lookup.status === "missing" ? "查無此學號" : null}
            {lookup.status === "error" ? lookup.message : null}
          </div>
        </aside>
      </section>
    </main>
  );
}
