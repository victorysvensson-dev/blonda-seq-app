import AppKit
import QuartzCore

/// Läser motorns position en gång per skärmbild och räknar ut en jämn spelhuvudsposition (bråkdel av ett steg),
/// så linjen glider i stället för att hoppa steg för steg. Mätarna läses också här (motorn nollställer sina toppar
/// vid varje läsning, så bara ett ställe får läsa dem).
final class PlayClock {
    static let shared = PlayClock()
    static let tick = Notification.Name("StudioTick")

    private(set) var playing = false
    /// Hörbart steg med bråkdel (0..<16), -1 när det är stoppat.
    private(set) var stepF: Double = -1
    /// Takten i arrangemanget som hörs, -1 utanför arrangemanget.
    private(set) var bar = -1
    /// Mätarvärden per spår (0..1, faller mjukt).
    private(set) var meters = [Double](repeating: 0, count: Tracks.count)
    private(set) var master: Double = 0

    private var lastStep = -1
    private var lastChange: CFTimeInterval = 0
    private var link: CADisplayLink?

    func start(on view: NSView) {
        guard link == nil else { return }
        let l = view.displayLink(target: self, selector: #selector(step(_:)))
        l.add(to: .main, forMode: .common)
        link = l
    }

    @objc private func step(_ l: CADisplayLink) {
        let e = StudioEngine.shared()
        let now = CACurrentMediaTime()
        playing = e.playing
        let s = e.currentStep
        if s != lastStep {
            // ny takt börjar när steget slår om till början (motorns takt schemaläggs lite före ljudet)
            if s >= 0 && (lastStep < 0 || s < lastStep) { bar = e.arrangementBar }
            lastStep = s; lastChange = now
        }
        if s < 0 {
            stepF = -1; bar = -1
        } else {
            if bar < 0 { bar = e.arrangementBar }
            let dur = 60.0 / max(40, StudioProject.current.bpm) / 4
            stepF = Double(s) + min(0.999, max(0, (now - lastChange) / dur))
        }
        let pk = e.trackPeaks()
        for i in 0..<min(pk.count, meters.count) {
            let v = min(1.2, pk[i].doubleValue)
            meters[i] = max(v, meters[i] * 0.88)
        }
        master = max(min(1.2, e.peak), master * 0.88)
        NotificationCenter.default.post(name: Self.tick, object: self)
    }

    /// Spelhuvudets position i takter från arrangemangets början (bråkdel), nil om arrangemanget inte spelar.
    var arrPosition: Double? {
        guard playing, bar >= 0, stepF >= 0 else { return nil }
        return Double(bar) + stepF / 16
    }

    func togglePlay() {
        let e = StudioEngine.shared()
        e.setPlaying(!e.playing)
    }
}
