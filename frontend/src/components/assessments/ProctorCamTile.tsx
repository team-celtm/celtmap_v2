import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, VideoOff, CheckCircle2, Shield } from 'lucide-react';

export type ProctorStatus = 'VERIFIED' | 'LOOKING_AWAY' | 'MULTIPLE_FACES' | 'CAMERA_BLOCKED';

interface ProctorCamTileProps {
  onStatusChange?: (status: ProctorStatus) => void;
  className?: string;
  compact?: boolean;
}

export const ProctorCamTile: React.FC<ProctorCamTileProps> = ({
  onStatusChange,
  className = '',
  compact = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [proctorStatus, setProctorStatus] = useState<ProctorStatus>('VERIFIED');
  const [warningCount, setWarningCount] = useState<number>(0);
  const [showWarningAlert, setShowWarningAlert] = useState<boolean>(false);

  // Keep ref of status for change tracking
  const currentStatusRef = useRef<ProctorStatus>('VERIFIED');
  const consecutiveLookingAwayRef = useRef<number>(0);

  // Initialize camera stream
  useEffect(() => {
    let isMounted = true;

    const startCamera = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 400 },
            height: { ideal: 300 },
            facingMode: 'user',
          },
          audio: false,
        });

        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        setHasPermission(true);

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch (err: any) {
        if (!isMounted) return;
        setHasPermission(false);
        setErrorMessage(err?.message || 'Webcam access denied. Camera is required for proctoring.');
        setProctorStatus('CAMERA_BLOCKED');
      }
    };

    void startCamera();

    return () => {
      isMounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  // Ensure video element plays stream if re-rendered
  useEffect(() => {
    if (videoRef.current && streamRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  });

  // Computer Vision Face & Gaze Detection Loop
  useEffect(() => {
    if (!hasPermission) return;

    let timer: ReturnType<typeof setInterval> | null = null;
    let lastFlagTime = 0;

    const analyzeFrame = async () => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState < 2) return;

      const width = 160;
      const height = 120;
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      ctx.drawImage(video, 0, 0, width, height);

      let detectedStatus: ProctorStatus = 'VERIFIED';

      // 1. Try Native Shape Detection API (available in modern Chromium/CEF)
      if ('FaceDetector' in window) {
        try {
          const detector = new (window as any).FaceDetector({
            fastMode: true,
            maxDetectedFaces: 4,
          });
          const faces = await detector.detect(canvas);

          if (!faces || faces.length === 0) {
            detectedStatus = 'CAMERA_BLOCKED';
          } else if (faces.length > 1) {
            detectedStatus = 'MULTIPLE_FACES';
          } else {
            const face = faces[0];
            const box = face.boundingBox;
            // Face center coordinates normalized to [0, 1]
            const cx = (box.x + box.width / 2) / width;
            const cy = (box.y + box.height / 2) / height;

            // Bounding box area ratio
            const faceArea = (box.width * box.height) / (width * height);

            // Gaze / head position analysis:
            // Centered face looking at the monitor:
            // - cx comfortably centered between 0.16 and 0.84
            // - cy comfortably positioned between 0.10 and 0.85
            // - faceArea >= 0.02
            const isLookingAway = cx < 0.16 || cx > 0.84 || cy > 0.85 || cy < 0.10 || faceArea < 0.02;

            detectedStatus = isLookingAway ? 'LOOKING_AWAY' : 'VERIFIED';
          }
        } catch {
          // Fall through to canvas pixel heuristic
          detectedStatus = runPixelHeuristic(ctx, width, height);
        }
      } else {
        // 2. High-performance Canvas Pixel Heuristic Fallback
        detectedStatus = runPixelHeuristic(ctx, width, height);
      }

      // Update status
      if (detectedStatus !== currentStatusRef.current) {
        currentStatusRef.current = detectedStatus;
        setProctorStatus(detectedStatus);
        onStatusChange?.(detectedStatus);
      }

      // Track consecutive looking away frames with debouncing & cooldown
      const now = Date.now();
      if (detectedStatus === 'LOOKING_AWAY') {
        consecutiveLookingAwayRef.current += 1;
        // Require at least 8 consecutive frames (~3.2s) of looking away to trigger visual warning
        if (consecutiveLookingAwayRef.current >= 8) {
          setShowWarningAlert(true);
          // Only increment official warning count after 14 sustained frames (~5.5s) and enforce 15s cooldown
          if (consecutiveLookingAwayRef.current >= 14 && now - lastFlagTime > 15000) {
            lastFlagTime = now;
            setWarningCount((c) => c + 1);
          }
        }
      } else {
        consecutiveLookingAwayRef.current = 0;
        setShowWarningAlert(false);
      }
    };

    timer = setInterval(() => {
      void analyzeFrame();
    }, 400);

    return () => {
      if (timer) clearInterval(timer);
    };
  }, [hasPermission, onStatusChange]);

  // Calibrated Grid-Cluster Skin Chrominance & Relative Face Pose Heuristic
  const runPixelHeuristic = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
  ): ProctorStatus => {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const totalPixels = width * height;

    let totalLuminance = 0;

    // Grid: 8 columns x 6 rows (20x20 pixel blocks)
    const cols = 8;
    const rows = 6;
    const blockW = width / cols; // 20
    const blockH = height / rows; // 20
    const gridSkinCount = new Int32Array(cols * rows);

    let totalSkinPixels = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      totalLuminance += lum;

      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

      // Calibrated human skin chrominance
      const isSkin = cr >= 135 && cr <= 170 && cb >= 85 && cb <= 126 && lum >= 40 && lum <= 235;

      if (isSkin) {
        totalSkinPixels++;
        const pixelIdx = i / 4;
        const x = pixelIdx % width;
        const y = Math.floor(pixelIdx / width);
        const col = Math.min(cols - 1, Math.floor(x / blockW));
        const row = Math.min(rows - 1, Math.floor(y / blockH));
        gridSkinCount[row * cols + col]++;
      }
    }

    const avgLuminance = totalLuminance / totalPixels;
    if (avgLuminance < 12 || avgLuminance > 248) {
      return 'CAMERA_BLOCKED';
    }

    // A block is considered a "skin block" if it has at least 80 skin pixels (20% of 400px block)
    const isSkinBlock = new Uint8Array(cols * rows);
    let skinBlockCount = 0;
    for (let k = 0; k < gridSkinCount.length; k++) {
      if (gridSkinCount[k] >= 80) {
        isSkinBlock[k] = 1;
        skinBlockCount++;
      }
    }

    // 1. NO CANDIDATE IN FRAME CHECK:
    // A seated examinee's face occupies at least 2 connected blocks (at least 350-400 skin pixels).
    // An empty room with background wood/shadows has scattered pixels with 0 or 1 skin block.
    if (totalSkinPixels < 350 || skinBlockCount < 2) {
      return 'CAMERA_BLOCKED'; // "No candidate face detected"
    }

    // 2. FIND CONNECTED COMPONENTS TO DETECT DISTINCT HUMAN CLUSTERS
    const visited = new Uint8Array(cols * rows);
    const clusters: { count: number; minCol: number; maxCol: number; minRow: number; maxRow: number }[] = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (isSkinBlock[idx] && !visited[idx]) {
          let count = 0;
          let minC = c, maxC = c, minR = r, maxR = r;
          const queue = [idx];
          visited[idx] = 1;

          while (queue.length > 0) {
            const curr = queue.pop()!;
            count++;
            const cr = Math.floor(curr / cols);
            const cc = curr % cols;
            if (cc < minC) minC = cc;
            if (cc > maxC) maxC = cc;
            if (cr < minR) minR = cr;
            if (cr > maxR) maxR = cr;

            const neighbors = [
              cr > 0 ? (cr - 1) * cols + cc : -1,
              cr < rows - 1 ? (cr + 1) * cols + cc : -1,
              cc > 0 ? cr * cols + (cc - 1) : -1,
              cc < cols - 1 ? cr * cols + (cc + 1) : -1,
            ];

            for (const n of neighbors) {
              if (n >= 0 && isSkinBlock[n] && !visited[n]) {
                visited[n] = 1;
                queue.push(n);
              }
            }
          }

          clusters.push({ count, minCol: minC, maxCol: maxC, minRow: minR, maxRow: maxR });
        }
      }
    }

    // Sort clusters by size
    clusters.sort((a, b) => b.count - a.count);
    const primary = clusters[0];

    // If primary cluster is too small to be a human face:
    if (!primary || primary.count < 2) {
      return 'CAMERA_BLOCKED';
    }

    // 3. MULTIPLE FACES CHECK: Only if there is a 2nd substantial cluster separated from primary
    if (clusters.length >= 2 && clusters[1].count >= 4) {
      const colDist = Math.abs(clusters[1].minCol - primary.maxCol);
      if (colDist >= 2) {
        return 'MULTIPLE_FACES';
      }
    }

    // 4. CANDIDATE CENTERING & GAZE (Scoped to primary face cluster):
    const facePixelMinX = primary.minCol * blockW;
    const facePixelMaxX = (primary.maxCol + 1) * blockW;
    const facePixelMinY = primary.minRow * blockH;
    const facePixelMaxY = (primary.maxRow + 1) * blockH;

    const faceMidX = (facePixelMinX + facePixelMaxX) / 2;
    const faceMidY = (facePixelMinY + facePixelMaxY) / 2;

    const cx = faceMidX / width;
    const cy = faceMidY / height;

    // Centering check: candidate seated in front of screen
    if (cx < 0.16 || cx > 0.84 || cy > 0.88 || cy < 0.12) {
      return 'LOOKING_AWAY';
    }

    // 5. LOCAL FACE SYMMETRY (Scoped strictly INSIDE primary face bounds to eliminate background wood false-positives):
    let leftFaceSkin = 0;
    let rightFaceSkin = 0;

    for (let r = 0; r < rows; r++) {
      if (r < primary.minRow || r > primary.maxRow) continue;
      for (let c = 0; c < cols; c++) {
        if (c < primary.minCol || c > primary.maxCol) continue;
        const blockSkin = gridSkinCount[r * cols + c];
        if (c * blockW + blockW / 2 < faceMidX) {
          leftFaceSkin += blockSkin;
        } else {
          rightFaceSkin += blockSkin;
        }
      }
    }

    const maxSide = Math.max(leftFaceSkin, rightFaceSkin);
    const minSide = Math.max(1, Math.min(leftFaceSkin, rightFaceSkin));
    if (maxSide / minSide > 3.4 && (leftFaceSkin + rightFaceSkin) > 600) {
      return 'LOOKING_AWAY';
    }

    // Candidate is seated in front of monitor facing the screen
    return 'VERIFIED';
  };

  const getStatusBadge = () => {
    switch (proctorStatus) {
      case 'VERIFIED':
        return {
          label: 'VERIFIED',
          color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
          dot: 'bg-emerald-500',
          borderColor: 'border-emerald-500/40',
          desc: 'Candidate seated · Eyes on screen',
        };
      case 'LOOKING_AWAY':
        return {
          label: 'LOOKING AWAY',
          color: 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/40',
          dot: 'bg-amber-500 animate-ping',
          borderColor: 'border-amber-500',
          desc: 'Candidate looking away — focus on screen',
        };
      case 'MULTIPLE_FACES':
        return {
          label: 'MULTIPLE FACES',
          color: 'bg-rose-500/20 text-rose-700 dark:text-rose-400 border-rose-500/40',
          dot: 'bg-rose-500 animate-ping',
          borderColor: 'border-rose-500',
          desc: 'Multiple individuals detected — review logged',
        };
      case 'CAMERA_BLOCKED':
      default:
        return {
          label: 'NO FACE DETECTED',
          color: 'bg-rose-500/20 text-rose-700 dark:text-rose-400 border-rose-500/40',
          dot: 'bg-rose-500',
          borderColor: 'border-rose-500/50',
          desc: 'No candidate in camera view — return to frame',
        };
    }
  };

  const statusConfig = getStatusBadge();

  return (
    <div
      className={`rounded-xl bg-white border-2 ${statusConfig.borderColor} p-3 flex flex-col gap-2.5 shadow-xs transition-colors ${className}`}
    >
      {/* Hidden processing canvas */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

      {/* Header Bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${statusConfig.dot}`} />
          <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-slate-800">
            PROCTOR VIEW
          </span>
        </div>

        <span
          className={`px-2 py-0.5 rounded-full font-mono text-[10px] font-bold border ${statusConfig.color}`}
        >
          ● {statusConfig.label}
        </span>
      </div>

      {/* Video Viewport */}
      <div className="relative w-full aspect-4/3 rounded-lg overflow-hidden bg-black border border-slate-200 flex items-center justify-center shadow-2xs">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover scale-x-[-1]"
        />

        {/* Status Overlay Badge in corner */}
        {hasPermission && (
          <div
            className={`absolute bottom-2 left-2 px-2.5 py-1 rounded-md backdrop-blur-md text-[10px] font-mono font-bold flex items-center gap-1.5 border shadow-xs ${statusConfig.color} bg-black/70`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
            <span>{statusConfig.label}</span>
          </div>
        )}

        {/* Warning Toast if Looking Away */}
        {showWarningAlert && (
          <div className="absolute top-2 inset-x-2 bg-amber-500/95 text-black px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-extrabold flex items-center justify-center gap-1.5 shadow-lg animate-bounce z-10">
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>WARNING: LOOK AT SCREEN</span>
          </div>
        )}

        {/* Error / Permission Overlay */}
        {hasPermission === false && (
          <div className="absolute inset-0 bg-slate-900/95 flex flex-col items-center justify-center p-3 text-center gap-2">
            <VideoOff className="w-6 h-6 text-rose-500" />
            <p className="text-[11px] text-slate-200 font-mono leading-tight">{errorMessage}</p>
          </div>
        )}
      </div>

      {/* Status Subtext */}
      {!compact && (
        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 pt-0.5 border-t border-slate-100">
          <span className="truncate">{statusConfig.desc}</span>
          {warningCount > 0 && (
            <span className="text-amber-600 font-bold shrink-0">
              {warningCount} flag{warningCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
