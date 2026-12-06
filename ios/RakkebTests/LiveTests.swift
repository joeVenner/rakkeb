import AVFoundation
import Testing
@testable import Rakkeb

struct LiveTests {
    @Test func speaksCompleteSentencesAsTheyStreamIn() {
        var offset = 0
        var spoken: [String] = []
        for caption in ["Fit the", "Fit the side panel first. Then", "Fit the side panel first. Then add 2.5 cm dowels? Yes"] {
            let (sentences, next) = SpeechText.completeSentences(in: caption, after: offset)
            spoken += sentences
            offset = next
        }
        #expect(spoken == ["Fit the side panel first.", "Then add 2.5 cm dowels?"])
        #expect(SpeechText.remainder(of: "Fit the side panel first. Then add 2.5 cm dowels? Yes", after: offset) == "Yes")
        #expect(SpeechText.remainder(of: "Done.", after: 5) == nil)
    }

    @Test func aTrailingFullStopWaitsForMoreText() {
        // "2." could become "2.5": only a stop followed by a space ends a sentence
        let (sentences, offset) = SpeechText.completeSentences(in: "Use screw 2.", after: 0)
        #expect(sentences.isEmpty)
        #expect(offset == 0)
    }

    @Test func handlesNonASCIIOffsets() {
        let text = "Le côté gauche d'abord. Puis l'étagère."
        let (sentences, offset) = SpeechText.completeSentences(in: text, after: 0)
        #expect(sentences == ["Le côté gauche d'abord."])
        #expect(SpeechText.remainder(of: text, after: offset) == "Puis l'étagère.")
    }

    @Test func recognisesItsOwnVoice() {
        let spoken = ["Line up the two side panels first.", "Then add the top shelf."]
        #expect(SpeechText.isEcho("line up the two side panels", of: spoken))
        #expect(SpeechText.isEcho("then add the top shelf to the side panels", of: spoken))
        #expect(!SpeechText.isEcho("wait which screw goes here", of: spoken))
        #expect(!SpeechText.isEcho("where does the shelf go", of: spoken))
        #expect(!SpeechText.isEcho("is this the right one", of: ["This is the one with the right holes, line it up with the one on the left."]))
        #expect(!SpeechText.isEcho("anything", of: []))
        #expect(!SpeechText.isEcho("", of: spoken))
    }

    @Test func countsWords() {
        #expect(SpeechText.wordCount("  where   is it ") == 3)
        #expect(SpeechText.wordCount("") == 0)
    }

    @Test func convertsRelayPCMToFloatSamples() throws {
        let format = try #require(AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24_000, channels: 1, interleaved: false))
        var pcm = Data()
        for sample: Int16 in [0, 16384, -32768, 32767] { withUnsafeBytes(of: sample.littleEndian) { pcm.append(contentsOf: $0) } }
        let buffer = try #require(LiveAudio.floatBuffer(fromPCM16: pcm, format: format))
        #expect(buffer.frameLength == 4)
        let samples = try #require(buffer.floatChannelData?[0])
        #expect(samples[0] == 0)
        #expect(samples[1] == 0.5)
        #expect(samples[2] == -1)
        #expect(abs(samples[3] - 1) < 0.0001)
        #expect(LiveAudio.floatBuffer(fromPCM16: Data([1]), format: format) == nil)
    }
}
