import AVFoundation
import Observation
import Speech

/// Suara menjadi teks berbahasa Indonesia. Diproses di perangkat bila didukung.
@MainActor
@Observable
final class SpeechRecognizer {
    private(set) var isListening = false
    private(set) var transcript = ""
    var message: String?

    @ObservationIgnored private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "id-ID"))
    @ObservationIgnored private let engine = AVAudioEngine()
    @ObservationIgnored private var request: SFSpeechAudioBufferRecognitionRequest?
    @ObservationIgnored private var task: SFSpeechRecognitionTask?

    var isOnDevice: Bool { recognizer?.supportsOnDeviceRecognition ?? false }

    func start() async {
        message = nil
        transcript = ""
        let allowed = await Self.requestSpeech()
        guard allowed, await AVAudioApplication.requestRecordPermission() else {
            message = String(localized: "Izinkan Mikrofon dan Pengenalan Ucapan di Pengaturan iOS, atau ketik saja.")
            return
        }
        guard let recognizer, recognizer.isAvailable else {
            message = String(localized: "Pengenalan suara tidak tersedia sekarang. Ketik saja.")
            return
        }
        do {
            try AVAudioSession.sharedInstance().setCategory(.record, mode: .measurement, options: .duckOthers)
            try AVAudioSession.sharedInstance().setActive(true, options: .notifyOthersOnDeactivation)
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            request.requiresOnDeviceRecognition = recognizer.supportsOnDeviceRecognition
            self.request = request
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                stop()
                message = String(localized: "Mikrofon tidak ditemukan. Ketik saja.")
                return
            }
            Self.tap(input, format: format, into: request)
            engine.prepare()
            try engine.start()
            isListening = true
            task = recognizer.recognitionTask(with: request) { [weak self] result, error in
                let text = result?.bestTranscription.formattedString
                let done = error != nil || result?.isFinal == true
                Task { @MainActor in
                    guard let self, self.request === request else { return }
                    if let text { self.transcript = text }
                    if done {
                        if self.transcript.isEmpty { self.message = String(localized: "Tidak ada ucapan yang terbaca.") }
                        self.stop()
                    }
                }
            }
        } catch {
            stop()
            message = String(localized: "Mikrofon tidak bisa dipakai. Ketik saja.")
        }
    }

    func stop() {
        if engine.isRunning { engine.stop() }
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        request = nil
        task?.cancel()
        task = nil
        isListening = false
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    // Dipanggil sistem dari antrean lain, jadi tidak boleh terikat main actor.
    nonisolated private static func requestSpeech() async -> Bool {
        await withCheckedContinuation { continuation in
            SFSpeechRecognizer.requestAuthorization { continuation.resume(returning: $0 == .authorized) }
        }
    }

    nonisolated private static func tap(_ node: AVAudioInputNode, format: AVAudioFormat, into request: SFSpeechAudioBufferRecognitionRequest) {
        node.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
    }
}
