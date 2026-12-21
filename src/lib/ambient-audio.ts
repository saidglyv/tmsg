import type { AmbientNoiseType } from '@/types'

class AmbientAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private activeNodes: AudioNode[] = []
  private currentType: AmbientNoiseType = 'off'
  private volume = 0.35
  private buffers = new Map<string, AudioBuffer>()

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this.volume
      this.masterGain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }
    return this.ctx
  }

  private clearNodes(): void {
    for (const node of this.activeNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          ;(node as AudioScheduledSourceNode).stop()
        }
      } catch {
        // Ignore already stopped sources
      }
      try {
        node.disconnect()
      } catch {
        // Ignore disconnect errors
      }
    }
    this.activeNodes = []
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    kind: 'white' | 'brown' | 'pink',
    durationSec = 4
  ): AudioBuffer {
    const key = kind + ':' + durationSec
    const cached = this.buffers.get(key)
    if (cached) return cached
    const sampleRate = ctx.sampleRate
    const length = sampleRate * durationSec
    const buffer = ctx.createBuffer(2, length, sampleRate)

    for (let ch = 0; ch < 2; ch += 1) {
      const data = buffer.getChannelData(ch)
      if (kind === 'white') {
        for (let i = 0; i < length; i += 1) {
          data[i] = (Math.random() * 2 - 1) * 0.45
        }
      } else if (kind === 'brown') {
        let lastOut = 0
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1
          lastOut = (lastOut + 0.02 * white) / 1.02
          data[i] = Math.max(-1, Math.min(1, lastOut * 3.2))
        }
      } else {
        // Pink noise (Paul Kellet's filter)
        let b0 = 0
        let b1 = 0
        let b2 = 0
        let b3 = 0
        let b4 = 0
        let b5 = 0
        let b6 = 0
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1
          b0 = 0.99886 * b0 + white * 0.0555179
          b1 = 0.99332 * b1 + white * 0.0750759
          b2 = 0.969 * b2 + white * 0.153852
          b3 = 0.8665 * b3 + white * 0.3104856
          b4 = 0.55 * b4 + white * 0.5329522
          b5 = -0.7616 * b5 - white * 0.016898
          const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.075
          b6 = white * 0.115926
          data[i] = Math.max(-1, Math.min(1, sample))
        }
      }
    }

    if (this.buffers.size >= 3) this.buffers.clear()
    this.buffers.set(key, buffer)
    return buffer
  }

  public start(type: AmbientNoiseType, volume?: number): void {
    if (typeof volume === 'number') {
      this.volume = Math.max(0, Math.min(1, volume))
    }

    if (type === 'off') {
      this.stop()
      return
    }

    const ctx = this.ensureContext()
    if (!ctx || !this.masterGain) return

    if (this.currentType === type && this.activeNodes.length > 0) {
      this.setVolume(this.volume)
      return
    }

    this.clearNodes()
    this.currentType = type

    const now = ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setTargetAtTime(this.volume, now, 0.08)

    if (type === 'white') {
      const src = ctx.createBufferSource()
      src.buffer = this.createNoiseBuffer(ctx, 'white', 4)
      src.loop = true

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 4800

      const gain = ctx.createGain()
      gain.gain.value = 0.35

      src.connect(lowpass)
      lowpass.connect(gain)
      gain.connect(this.masterGain)
      src.start()

      this.activeNodes.push(src, lowpass, gain)
    } else if (type === 'brown') {
      const src = ctx.createBufferSource()
      src.buffer = this.createNoiseBuffer(ctx, 'brown', 5)
      src.loop = true

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 650

      const gain = ctx.createGain()
      gain.gain.value = 0.8

      src.connect(lowpass)
      lowpass.connect(gain)
      gain.connect(this.masterGain)
      src.start()

      this.activeNodes.push(src, lowpass, gain)
    } else if (type === 'rain') {
      // Layer 1: steady soft rain bed (bandpass pink noise)
      const bedSrc = ctx.createBufferSource()
      bedSrc.buffer = this.createNoiseBuffer(ctx, 'pink', 5)
      bedSrc.loop = true

      const bedBand = ctx.createBiquadFilter()
      bedBand.type = 'bandpass'
      bedBand.frequency.value = 1100
      bedBand.Q.value = 0.55

      const bedGain = ctx.createGain()
      bedGain.gain.value = 0.55

      const lfo = ctx.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 0.14
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 0.08
      lfo.connect(lfoGain)
      lfoGain.connect(bedGain.gain)

      bedSrc.connect(bedBand)
      bedBand.connect(bedGain)
      bedGain.connect(this.masterGain)

      // Layer 2: distant warm rumble
      const rumbleSrc = ctx.createBufferSource()
      rumbleSrc.buffer = this.createNoiseBuffer(ctx, 'brown', 5)
      rumbleSrc.loop = true

      const rumbleFilter = ctx.createBiquadFilter()
      rumbleFilter.type = 'lowpass'
      rumbleFilter.frequency.value = 260

      const rumbleGain = ctx.createGain()
      rumbleGain.gain.value = 0.32

      rumbleSrc.connect(rumbleFilter)
      rumbleFilter.connect(rumbleGain)
      rumbleGain.connect(this.masterGain)

      // Layer 3: high soft drizzle hiss
      const drizzleSrc = ctx.createBufferSource()
      drizzleSrc.buffer = this.createNoiseBuffer(ctx, 'white', 3)
      drizzleSrc.loop = true

      const drizzleFilter = ctx.createBiquadFilter()
      drizzleFilter.type = 'highpass'
      drizzleFilter.frequency.value = 3200

      const drizzleLow = ctx.createBiquadFilter()
      drizzleLow.type = 'lowpass'
      drizzleLow.frequency.value = 7800

      const drizzleGain = ctx.createGain()
      drizzleGain.gain.value = 0.09

      drizzleSrc.connect(drizzleFilter)
      drizzleFilter.connect(drizzleLow)
      drizzleLow.connect(drizzleGain)
      drizzleGain.connect(this.masterGain)

      bedSrc.start()
      lfo.start()
      rumbleSrc.start()
      drizzleSrc.start()

      this.activeNodes.push(
        bedSrc,
        bedBand,
        bedGain,
        lfo,
        lfoGain,
        rumbleSrc,
        rumbleFilter,
        rumbleGain,
        drizzleSrc,
        drizzleFilter,
        drizzleLow,
        drizzleGain
      )
    } else if (type === 'cafe') {
      // Layer 1: Warm wooden room acoustic foundation
      const roomSrc = ctx.createBufferSource()
      roomSrc.buffer = this.createNoiseBuffer(ctx, 'brown', 6)
      roomSrc.loop = true

      const roomLow = ctx.createBiquadFilter()
      roomLow.type = 'lowpass'
      roomLow.frequency.value = 360

      const roomGain = ctx.createGain()
      roomGain.gain.value = 0.42

      roomSrc.connect(roomLow)
      roomLow.connect(roomGain)
      roomGain.connect(this.masterGain)
      roomSrc.start()

      this.activeNodes.push(roomSrc, roomLow, roomGain)

      // Layer 2: Multi-band muffled vocal murmur formants with organic LFO swells
      const pinkBuf = this.createNoiseBuffer(ctx, 'pink', 6)
      const murmurBands: ReadonlyArray<{
        freq: number
        q: number
        baseGain: number
        lfoRate: number
        lfoDepth: number
      }> = [
        { freq: 440, q: 1.4, baseGain: 0.28, lfoRate: 0.19, lfoDepth: 0.11 },
        { freq: 880, q: 1.7, baseGain: 0.22, lfoRate: 0.31, lfoDepth: 0.09 },
        { freq: 1520, q: 2.1, baseGain: 0.12, lfoRate: 0.43, lfoDepth: 0.06 },
      ]

      for (const band of murmurBands) {
        const src = ctx.createBufferSource()
        src.buffer = pinkBuf
        src.loop = true

        const bp = ctx.createBiquadFilter()
        bp.type = 'bandpass'
        bp.frequency.value = band.freq
        bp.Q.value = band.q

        const lpMuffle = ctx.createBiquadFilter()
        lpMuffle.type = 'lowpass'
        lpMuffle.frequency.value = 2100

        const gain = ctx.createGain()
        gain.gain.value = band.baseGain

        const lfo = ctx.createOscillator()
        lfo.type = 'sine'
        lfo.frequency.value = band.lfoRate

        const lfoGain = ctx.createGain()
        lfoGain.gain.value = band.lfoDepth

        lfo.connect(lfoGain)
        lfoGain.connect(gain.gain)

        src.connect(bp)
        bp.connect(lpMuffle)
        lpMuffle.connect(gain)
        gain.connect(this.masterGain)

        src.start()
        lfo.start()

        this.activeNodes.push(src, bp, lpMuffle, gain, lfo, lfoGain)
      }
    }
  }

  public setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume))
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05)
    }
  }

  public stop(): void {
    this.currentType = 'off'
    this.clearNodes()
  }

  public playCompletionChime(volume = 0.7): void {
    const clampedVol = Math.max(0, Math.min(1, volume))
    if (clampedVol <= 0.01) return

    const ctx = this.ensureContext()
    if (!ctx) return

    const now = ctx.currentTime
    const notes = [523.25, 659.25, 783.99] // C5, E5, G5
    const peak = 0.24 * clampedVol

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq

      const start = now + idx * 0.14
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.55)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.6)
    })
  }
}

export const ambientAudio = new AmbientAudioEngine()
