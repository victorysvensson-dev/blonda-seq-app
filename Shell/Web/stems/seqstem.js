// ---- STFT/iSTFT för HTDemucs. Ur demucs-js (MIT License, Copyright (c) Kevin Gibbons and contributors),
// https://github.com/bakkot/demucs-js — oförändrad utom att "export" tagits bort.
/**
 * Cooley-Tukey FFT algorithm
 */
function fft(realInput, imagInput = null) {
    const n = realInput.length;
    // Check if power of 2
    if ((n & (n - 1)) !== 0) {
        throw new Error('FFT size must be power of 2');
    }
    const real = new Float32Array(realInput);
    const imag = imagInput ? new Float32Array(imagInput) : new Float32Array(n);
    // Bit-reversal permutation
    let j = 0;
    for (let i = 0; i < n - 1; i++) {
        if (i < j) {
            [real[i], real[j]] = [real[j], real[i]];
            [imag[i], imag[j]] = [imag[j], imag[i]];
        }
        let k = n >> 1;
        while (k <= j) {
            j -= k;
            k >>= 1;
        }
        j += k;
    }
    // Cooley-Tukey decimation-in-time
    for (let len = 2; len <= n; len <<= 1) {
        const halfLen = len >> 1;
        const angle = (-2 * Math.PI) / len;
        for (let i = 0; i < n; i += len) {
            let wr = 1, wi = 0;
            for (let j = 0; j < halfLen; j++) {
                const k = i + j;
                const l = k + halfLen;
                const tr = wr * real[l] - wi * imag[l];
                const ti = wr * imag[l] + wi * real[l];
                real[l] = real[k] - tr;
                imag[l] = imag[k] - ti;
                real[k] += tr;
                imag[k] += ti;
                const wtemp = wr;
                wr = wtemp * Math.cos(angle) - wi * Math.sin(angle);
                wi = wtemp * Math.sin(angle) + wi * Math.cos(angle);
            }
        }
    }
    return { real, imag };
}
/**
 * Inverse FFT
 */
function ifft(realInput, imagInput) {
    const n = realInput.length;
    // IFFT = conj(FFT(conj(x))) / n
    // Conjugate input
    const imagConj = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        imagConj[i] = -imagInput[i];
    }
    // Forward FFT
    const result = fft(realInput, imagConj);
    // Conjugate and normalize output
    for (let i = 0; i < n; i++) {
        result.real[i] /= n;
        result.imag[i] = -result.imag[i] / n;
    }
    return result;
}
function hannWindow(n) {
    const window = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / n));
    }
    return window;
}
/**
 * Pad array with reflect mode
 * Matches PyTorch's F.pad with mode='reflect'
 */
function padReflect(arr, padLeft, padRight) {
    const length = arr.length;
    const newLength = length + padLeft + padRight;
    const result = new Float32Array(newLength);
    // Copy original data
    for (let i = 0; i < length; i++) {
        result[padLeft + i] = arr[i];
    }
    // Reflect left
    for (let i = 0; i < padLeft; i++) {
        const srcIdx = padLeft - i;
        result[i] = result[srcIdx];
    }
    // Reflect right
    for (let i = 0; i < padRight; i++) {
        const dstIdx = padLeft + length + i;
        const srcIdx = padLeft + length - 2 - i;
        result[dstIdx] = result[srcIdx];
    }
    return result;
}
/**
 * Pad1d - matches Python's pad1d function
 */
function pad1d(x, paddings, mode = 'constant') {
    const length = x.shape[x.shape.length - 1];
    const [paddingLeft, paddingRight] = paddings;
    let xData = x.data;
    let xShape = x.shape;
    let actualPaddingLeft = paddingLeft;
    let actualPaddingRight = paddingRight;
    // Handle reflect mode with small input
    if (mode === 'reflect') {
        const maxPad = Math.max(paddingLeft, paddingRight);
        if (length <= maxPad) {
            const extraPad = maxPad - length + 1;
            const extraPadRight = Math.min(paddingRight, extraPad);
            const extraPadLeft = extraPad - extraPadRight;
            // First pad with zeros
            const shape = [...xShape];
            shape[shape.length - 1] = length + extraPadLeft + extraPadRight;
            const totalSize = shape.reduce((a, b) => a * b, 1);
            const tempData = new Float32Array(totalSize);
            const outerSize = totalSize / shape[shape.length - 1];
            const newLength = shape[shape.length - 1];
            for (let i = 0; i < outerSize; i++) {
                for (let j = 0; j < length; j++) {
                    tempData[i * newLength + extraPadLeft + j] = xData[i * length + j];
                }
            }
            xData = tempData;
            xShape = shape;
            actualPaddingLeft = paddingLeft - extraPadLeft;
            actualPaddingRight = paddingRight - extraPadRight;
        }
    }
    const currentLength = xShape[xShape.length - 1];
    const shape = [...xShape];
    shape[shape.length - 1] = currentLength + actualPaddingLeft + actualPaddingRight;
    const totalSize = shape.reduce((a, b) => a * b, 1);
    const out = new Float32Array(totalSize);
    const outerSize = totalSize / shape[shape.length - 1];
    const outputLength = shape[shape.length - 1];
    for (let i = 0; i < outerSize; i++) {
        const srcOffset = i * currentLength;
        const dstOffset = i * outputLength;
        if (mode === 'constant') {
            // Copy data with zero padding
            for (let j = 0; j < currentLength; j++) {
                out[dstOffset + actualPaddingLeft + j] = xData[srcOffset + j];
            }
        }
        else if (mode === 'reflect') {
            // Extract slice for this outer dimension
            const slice = xData.slice(srcOffset, srcOffset + currentLength);
            const padded = padReflect(slice, actualPaddingLeft, actualPaddingRight);
            for (let j = 0; j < outputLength; j++) {
                out[dstOffset + j] = padded[j];
            }
        }
    }
    return { data: out, shape: shape };
}
/**
 * STFT - Short-Time Fourier Transform
 * Matches PyTorch's torch.stft behavior
 */
function stft(x, nFft, hopLength, window, normalized = true, center = true, padMode = 'reflect') {
    // x is {data, shape} where shape is [batch, length]
    const [batch, length] = x.shape;
    let inputData = x.data;
    let inputLength = length;
    // Center padding
    if (center) {
        const pad = Math.floor(nFft / 2);
        const padded = pad1d(x, [pad, pad], padMode);
        inputData = padded.data;
        inputLength = padded.shape[padded.shape.length - 1];
    }
    // Calculate number of frames
    const numFrames = Math.floor((inputLength - nFft) / hopLength) + 1;
    const numFreqs = Math.floor(nFft / 2) + 1;
    // Output: [batch, freqs, frames] complex
    const realOut = new Float32Array(batch * numFreqs * numFrames);
    const imagOut = new Float32Array(batch * numFreqs * numFrames);
    // Normalization factor
    const norm = normalized ? 1.0 / Math.sqrt(nFft) : 1.0;
    for (let b = 0; b < batch; b++) {
        for (let frame = 0; frame < numFrames; frame++) {
            const frameStart = frame * hopLength;
            // Apply window and prepare for FFT
            const frameData = new Float32Array(nFft);
            for (let i = 0; i < nFft; i++) {
                const idx = b * inputLength + frameStart + i;
                frameData[i] = inputData[idx] * window[i] * norm;
            }
            // Compute FFT
            const { real, imag } = fft(frameData);
            // Store only positive frequencies (up to Nyquist)
            for (let freq = 0; freq < numFreqs; freq++) {
                const outIdx = b * numFreqs * numFrames + freq * numFrames + frame;
                realOut[outIdx] = real[freq];
                imagOut[outIdx] = imag[freq];
            }
        }
    }
    return {
        real: { data: realOut, shape: [batch, numFreqs, numFrames] },
        imag: { data: imagOut, shape: [batch, numFreqs, numFrames] },
    };
}
function spectro(x, nFft = 512, hopLength = null) {
    if (hopLength === null) {
        hopLength = Math.floor(nFft / 4);
    }
    // x has shape [..., length]
    const originalShape = x.shape;
    const length = originalShape[originalShape.length - 1];
    // Reshape to [batch, length]
    const otherSize = x.data.length / length;
    const reshapedX = {
        data: x.data,
        shape: [otherSize, length],
    };
    const window = hannWindow(nFft);
    const result = stft(reshapedX, nFft, hopLength, window, true, true, 'reflect');
    // Reshape back to [..., freqs, frames]
    const [batch, freqs, frames] = result.real.shape;
    const outputShape = [...originalShape.slice(0, -1), freqs, frames];
    return {
        real: { data: result.real.data, shape: outputShape },
        imag: { data: result.imag.data, shape: outputShape },
    };
}
function spec(x) {
    const hl = 1024;
    // le = ceil(x.shape[-1] / hl)
    const lastDimLength = x.shape[x.shape.length - 1];
    const le = Math.ceil(lastDimLength / hl);
    // pad = hl // 2 * 3
    const pad = Math.floor(hl / 2) * 3;
    // Pad input
    const paddingRight = pad + le * hl - lastDimLength;
    const paddedX = pad1d(x, [pad, paddingRight], 'reflect');
    // Compute spectrogram
    const z = spectro(paddedX, 4096, hl);
    // z[..., :-1, :] - remove last frequency bin
    const zShape = z.real.shape;
    const newFreqs = zShape[zShape.length - 2] - 1;
    const frames = zShape[zShape.length - 1];
    const outerSize = z.real.data.length / (zShape[zShape.length - 2] * frames);
    const newShape = [...zShape];
    newShape[newShape.length - 2] = newFreqs;
    const newSize = newShape.reduce((a, b) => a * b, 1);
    const newReal = new Float32Array(newSize);
    const newImag = new Float32Array(newSize);
    for (let i = 0; i < outerSize; i++) {
        for (let freq = 0; freq < newFreqs; freq++) {
            for (let frame = 0; frame < frames; frame++) {
                const oldIdx = i * zShape[zShape.length - 2] * frames + freq * frames + frame;
                const newIdx = i * newFreqs * frames + freq * frames + frame;
                newReal[newIdx] = z.real.data[oldIdx];
                newImag[newIdx] = z.imag.data[oldIdx];
            }
        }
    }
    // z[..., 2:2+le] - slice frames
    const slicedShape = [...newShape];
    slicedShape[slicedShape.length - 1] = le;
    const slicedSize = slicedShape.reduce((a, b) => a * b, 1);
    const slicedReal = new Float32Array(slicedSize);
    const slicedImag = new Float32Array(slicedSize);
    for (let i = 0; i < outerSize; i++) {
        for (let freq = 0; freq < newFreqs; freq++) {
            for (let frame = 0; frame < le; frame++) {
                const srcIdx = i * newFreqs * frames + freq * frames + (2 + frame);
                const dstIdx = i * newFreqs * le + freq * le + frame;
                slicedReal[dstIdx] = newReal[srcIdx];
                slicedImag[dstIdx] = newImag[srcIdx];
            }
        }
    }
    return {
        real: { data: slicedReal, shape: slicedShape },
        imag: { data: slicedImag, shape: slicedShape },
    };
}
function magnitude(z) {
    // z is complex with shape [B, C, Fr, T]
    const [B, C, Fr, T] = z.real.shape;
    // view_as_real adds a dimension of size 2 at the end: [B, C, Fr, T, 2]
    // permute(0, 1, 4, 2, 3) -> [B, C, 2, Fr, T]
    // reshape to [B, C*2, Fr, T]
    const outShape = [B, C * 2, Fr, T];
    const outSize = B * C * 2 * Fr * T;
    const out = new Float32Array(outSize);
    for (let b = 0; b < B; b++) {
        for (let c = 0; c < C; c++) {
            for (let fr = 0; fr < Fr; fr++) {
                for (let t = 0; t < T; t++) {
                    const srcIdx = b * C * Fr * T + c * Fr * T + fr * T + t;
                    // Real part goes to channel c*2
                    const dstIdxReal = b * (C * 2) * Fr * T + c * 2 * Fr * T + fr * T + t;
                    out[dstIdxReal] = z.real.data[srcIdx];
                    // Imag part goes to channel c*2+1
                    const dstIdxImag = b * (C * 2) * Fr * T + (c * 2 + 1) * Fr * T + fr * T + t;
                    out[dstIdxImag] = z.imag.data[srcIdx];
                }
            }
        }
    }
    return { data: out, shape: outShape };
}
/**
 * ISTFT - Inverse Short-Time Fourier Transform
 * Matches PyTorch's torch.istft behavior
 */
function istft(z, nFft, hopLength, window, normalized = true, length = null, center = true) {
    // z is complex with shape [batch, freqs, frames]
    const [batch, freqs, numFrames] = z.real.shape;
    if (2 * freqs - 2 !== nFft) {
        throw new Error(`Expected freqs = nFft/2 + 1, got freqs=${freqs}, nFft=${nFft}`);
    }
    // Calculate output length
    let outputLength;
    if (length !== null) {
        outputLength = length;
    }
    else {
        outputLength = nFft + (numFrames - 1) * hopLength;
    }
    // Account for center padding
    if (center) {
        outputLength -= nFft;
    }
    // Initialize output
    const output = new Float32Array(batch * outputLength);
    const windowSum = new Float32Array(batch * outputLength);
    // Normalization factor
    const norm = normalized ? Math.sqrt(nFft) : 1.0;
    for (let b = 0; b < batch; b++) {
        for (let frame = 0; frame < numFrames; frame++) {
            // Reconstruct full FFT spectrum (including negative frequencies)
            const fullReal = new Float32Array(nFft);
            const fullImag = new Float32Array(nFft);
            // Positive frequencies (0 to Nyquist)
            for (let freq = 0; freq < freqs; freq++) {
                const idx = b * freqs * numFrames + freq * numFrames + frame;
                fullReal[freq] = z.real.data[idx];
                fullImag[freq] = z.imag.data[idx];
            }
            // Negative frequencies (conjugate symmetry)
            for (let freq = freqs; freq < nFft; freq++) {
                const mirrorFreq = nFft - freq;
                fullReal[freq] = fullReal[mirrorFreq];
                fullImag[freq] = -fullImag[mirrorFreq];
            }
            // Inverse FFT
            const frameData = ifft(fullReal, fullImag);
            // Apply window and overlap-add
            const frameStart = frame * hopLength - (center ? nFft / 2 : 0);
            for (let i = 0; i < nFft; i++) {
                const outputIdx = frameStart + i;
                if (outputIdx >= 0 && outputIdx < outputLength) {
                    const globalIdx = b * outputLength + outputIdx;
                    output[globalIdx] += frameData.real[i] * window[i] * norm;
                    windowSum[globalIdx] += window[i] * window[i];
                }
            }
        }
    }
    // Normalize by window sum
    for (let i = 0; i < output.length; i++) {
        if (windowSum[i] > 1e-8) {
            output[i] /= windowSum[i];
        }
    }
    return {
        data: output,
        shape: [batch, outputLength],
    };
}
function ispectro(z, hopLength = null, length = null) {
    // z has shape [..., freqs, frames] with real and imag
    const originalShape = z.real.shape;
    const freqs = originalShape[originalShape.length - 2];
    const frames = originalShape[originalShape.length - 1];
    const nFft = 2 * freqs - 2;
    if (hopLength === null) {
        hopLength = Math.floor(nFft / 4);
    }
    // Reshape to [batch, freqs, frames]
    const otherSize = z.real.data.length / (freqs * frames);
    const reshapedZ = {
        real: { data: z.real.data, shape: [otherSize, freqs, frames] },
        imag: { data: z.imag.data, shape: [otherSize, freqs, frames] },
    };
    const window = hannWindow(nFft);
    const result = istft(reshapedZ, nFft, hopLength, window, true, length, true);
    // Reshape back to [..., length]
    const outputLength = result.shape[1];
    const outputShape = [...originalShape.slice(0, -2), outputLength];
    return {
        data: result.data,
        shape: outputShape,
    };
}
/**
 * Pad complex tensor on frequency or time dimensions
 */
function padComplex(z, padFreq, padTime) {
    const shape = z.real.shape;
    const ndim = shape.length;
    // padFreq is [left, right] for second-to-last dimension
    // padTime is [left, right] for last dimension
    const [padFreqLeft, padFreqRight] = padFreq;
    const [padTimeLeft, padTimeRight] = padTime;
    const oldFreqs = shape[ndim - 2];
    const oldFrames = shape[ndim - 1];
    const newFreqs = oldFreqs + padFreqLeft + padFreqRight;
    const newFrames = oldFrames + padTimeLeft + padTimeRight;
    const newShape = [...shape];
    newShape[ndim - 2] = newFreqs;
    newShape[ndim - 1] = newFrames;
    const totalSize = newShape.reduce((a, b) => a * b, 1);
    const newReal = new Float32Array(totalSize);
    const newImag = new Float32Array(totalSize);
    const outerSize = totalSize / (newFreqs * newFrames);
    for (let i = 0; i < outerSize; i++) {
        for (let freq = 0; freq < oldFreqs; freq++) {
            for (let frame = 0; frame < oldFrames; frame++) {
                const oldIdx = i * oldFreqs * oldFrames + freq * oldFrames + frame;
                const newIdx = i * newFreqs * newFrames + (freq + padFreqLeft) * newFrames + (frame + padTimeLeft);
                newReal[newIdx] = z.real.data[oldIdx];
                newImag[newIdx] = z.imag.data[oldIdx];
            }
        }
    }
    return {
        real: { data: newReal, shape: newShape },
        imag: { data: newImag, shape: newShape },
    };
}
function ispec(z, length) {
    const hl = 1024;
    // z = F.pad(z, (0, 0, 0, 1)) - pad frequency dimension by 1 on the right
    let paddedZ = padComplex(z, [0, 1], [0, 0]);
    // z = F.pad(z, (2, 2)) - pad time dimension by 2 on each side
    paddedZ = padComplex(paddedZ, [0, 0], [2, 2]);
    // Compute parameters
    const pad = Math.floor(hl / 2) * 3;
    const le = hl * Math.ceil(length / hl) + 2 * pad;
    // Inverse spectrogram
    const x = ispectro(paddedZ, hl, le);
    // Crop to desired length: x[..., pad: pad + length]
    const shape = x.shape;
    const lastDim = shape.length - 1;
    const totalLength = shape[lastDim];
    const newShape = [...shape];
    newShape[lastDim] = length;
    const totalSize = newShape.reduce((a, b) => a * b, 1);
    const newData = new Float32Array(totalSize);
    const outerSize = totalSize / length;
    for (let i = 0; i < outerSize; i++) {
        for (let j = 0; j < length; j++) {
            const oldIdx = i * totalLength + pad + j;
            const newIdx = i * length + j;
            newData[newIdx] = x.data[oldIdx];
        }
    }
    return { data: newData, shape: newShape };
}

// BLONDA AMALGAMATE — analysmotor. Rena funktioner, ingen DOM. Körs i worker och i Node (tester).
var DSP = (function () {
  'use strict';
  const plans = {};
  function getPlan(n) {
    if (plans[n]) return plans[n];
    const bits = Math.round(Math.log2(n));
    const rev = new Uint32Array(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r; }
    const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2), win = new Float64Array(n);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
    for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
    return (plans[n] = { n, rev, cos, sin, win, re: new Float64Array(n), im: new Float64Array(n) });
  }
  function fft(p) {
    const n = p.n, rev = p.rev, cos = p.cos, sin = p.sin, re = p.re, im = p.im;
    for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = cos[k], wi = -sin[k], a = i + j, b = a + half;
          const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        }
      }
    }
  }
  function biquad(x, b0, b1, b2, a1, a2) {
    const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < x.length; i++) { const xi = x[i]; const v = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = xi; y2 = y1; y1 = v; y[i] = v; }
    return y;
  }
  function kWeight(x, sr) {
    let G = 3.99984385397, Q = 0.7071752369554193, fc = 1681.9744509555319;
    let A = Math.pow(10, G / 40), w0 = 2 * Math.PI * fc / sr, al = Math.sin(w0) / (2 * Q), c = Math.cos(w0), sA = Math.sqrt(A);
    let a0 = (A + 1) - (A - 1) * c + 2 * sA * al;
    let y = biquad(x, A * ((A + 1) + (A - 1) * c + 2 * sA * al) / a0, -2 * A * ((A - 1) + (A + 1) * c) / a0, A * ((A + 1) + (A - 1) * c - 2 * sA * al) / a0, 2 * ((A - 1) - (A + 1) * c) / a0, ((A + 1) - (A - 1) * c - 2 * sA * al) / a0);
    Q = 0.5003270373253953; fc = 38.13547087613982; w0 = 2 * Math.PI * fc / sr; al = Math.sin(w0) / (2 * Q); c = Math.cos(w0); a0 = 1 + al;
    return biquad(y, (1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, -2 * c / a0, (1 - al) / a0);
  }
  // Integrerad loudness enligt BS.1770 (gating), på de kanaler som skickas in.
  function loudness(chs, sr) {
    const blk = Math.round(0.4 * sr), step = Math.round(0.1 * sr), n = chs[0].length;
    if (n < blk) return -70;
    const nb = Math.floor((n - blk) / step) + 1, z = new Float64Array(nb);
    for (const ch of chs) {
      const y = kWeight(ch, sr);
      const ps = new Float64Array(Math.floor(n / step));
      for (let s = 0; s < ps.length; s++) { let a = 0; const o = s * step; for (let i = 0; i < step; i++) { const v = y[o + i]; a += v * v; } ps[s] = a; }
      for (let j = 0; j < nb; j++) { let a = 0; for (let s = j; s < j + 4 && s < ps.length; s++) a += ps[s]; z[j] += a / blk; }
    }
    let sum = 0, cnt = 0;
    for (let j = 0; j < nb; j++) if (-0.691 + 10 * Math.log10(z[j] + 1e-20) > -70) { sum += z[j]; cnt++; }
    if (!cnt) return -70;
    const rel = -0.691 + 10 * Math.log10(sum / cnt) - 10;
    let s2 = 0, c2 = 0;
    for (let j = 0; j < nb; j++) if (-0.691 + 10 * Math.log10(z[j] + 1e-20) > Math.max(rel, -70)) { s2 += z[j]; c2++; }
    return c2 ? -0.691 + 10 * Math.log10(s2 / c2) : -70;
  }
  function median(arr) { if (!arr.length) return 0; const a = Array.from(arr).sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; }
  function linfit(ys) { // y = a + b*i
    const n = ys.length; let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < n; i++) { sx += i; sy += ys[i]; sxx += i * i; sxy += i * ys[i]; }
    const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - b * sx) / n;
    let r = 0; for (let i = 0; i < n; i++) { const e = ys[i] - (a + b * i); r += e * e; }
    return { a, b, rms: Math.sqrt(r / n) };
  }
  const MAJ = [6.6, 2.0, 3.5, 2.3, 4.6, 4.0, 2.5, 5.2, 2.4, 3.7, 2.3, 3.4];
  const MIN = [6.5, 2.7, 3.5, 5.4, 2.6, 3.5, 2.5, 5.2, 4.0, 2.7, 4.3, 3.2];
  const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function pearson(a, b, shift) {
    let ma = 0, mb = 0; for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; } ma /= 12; mb /= 12;
    let num = 0, da = 0, db = 0;
    for (let i = 0; i < 12; i++) { const x = a[(i + shift) % 12] - ma, y = b[i] - mb; num += x * y; da += x * x; db += y * y; }
    return num / (Math.sqrt(da * db) || 1);
  }
  function keyFromChroma(ch) {
    let best = -2, second = -2, bi = 0;
    const sc = new Float32Array(24);
    for (let t = 0; t < 12; t++) { sc[t] = pearson(ch, MAJ, t); sc[12 + t] = pearson(ch, MIN, t); }
    for (let i = 0; i < 24; i++) { if (sc[i] > best) { second = best; best = sc[i]; bi = i; } else if (sc[i] > second) second = sc[i]; }
    const minor = bi >= 12, tonic = bi % 12;
    const relMaj = minor ? (tonic + 3) % 12 : tonic;
    const num = ((relMaj * 7) % 12 + 7) % 12 + 1;
    return { idx: bi, tonic, minor, name: NOTE[tonic] + (minor ? 'm' : ''), camelot: num + (minor ? 'A' : 'B'), camNum: num, conf: Math.max(0, best - second), corr: best };
  }

  // Kroma per STFT-ruta ur spektrumtoppar, med stämningskorrigering och nedviktade övertoner.
  function chromaPass(x, n, sr, g, prog) {
    // --- STFT 2: kroma och tonart
    const n2 = 8192, h2 = 2048, p2 = getPlan(n2);
    const Fc = Math.max(1, Math.floor((n - n2) / h2) + 1);
    const kLo = Math.ceil(60 * n2 / sr), kHi = Math.min(n2 / 2 - 2, Math.floor(3000 * n2 / sr));
    let pkP = new Float32Array(65536), pkW = new Float32Array(65536), pkF = new Int32Array(65536), np = 0;
    const mg2 = new Float64Array(n2 / 2);
    let tr = 0, ti = 0; const tmpW = new Float32Array(n2 / 2);
    for (let f = 0; f < Fc && n >= n2; f++) {
      const o = f * h2, re = p2.re, im = p2.im, w = p2.win;
      for (let i = 0; i < n2; i++) { re[i] = x[o + i] * w[i] * g; im[i] = 0; }
      fft(p2);
      let mx = 0;
      for (let k = kLo - 1; k <= kHi + 1; k++) { const m = Math.sqrt(re[k] * re[k] + im[k] * im[k]); mg2[k] = m; if (m > mx) mx = m; }
      const th = mx * 0.01, fp0 = np;
      if (mx > 1e-4) for (let k = kLo; k <= kHi; k++) {
        const m = mg2[k];
        if (m > th && m > mg2[k - 1] && m >= mg2[k + 1]) {
          const la = Math.log(mg2[k - 1] + 1e-12), lb = Math.log(m + 1e-12), lc = Math.log(mg2[k + 1] + 1e-12), d = la - 2 * lb + lc;
          const off = d < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (la - lc) / d)) : 0;
          const fr = (k + off) * sr / n2, pitch = 69 + 12 * Math.log2(fr / 440);
          if (np >= pkP.length) { const a = new Float32Array(np * 2); a.set(pkP); pkP = a; const b = new Float32Array(np * 2); b.set(pkW); pkW = b; const c = new Int32Array(np * 2); c.set(pkF); pkF = c; }
          pkP[np] = pitch; pkW[np] = m; pkF[np] = f; np++;
        }
      }
      // övertoner: en topp som har en stark deltonsgrund en duodecima (3:1) eller stor ters+2 oktaver (5:1) under sig
      // är troligen en överton och får väga mindre, annars drar kvinten/tersen i tonartsbedömningen.
      for (let i = fp0; i < np; i++) {
        let w = 1; const p = pkP[i], m = pkW[i];
        for (let j = fp0; j < i; j++) { const dd = p - pkP[j]; if ((Math.abs(dd - 19.02) < 0.35 || Math.abs(dd - 27.86) < 0.35 || Math.abs(dd - 33.69) < 0.35) && pkW[j] > 0.4 * m) { w = 0.25; break; } }
        const fr = 440 * Math.pow(2, (p - 69) / 12);
        tmpW[i - fp0] = w * Math.sqrt(m) * (fr > 1000 ? 1000 / fr : 1) * (fr < 100 ? 0.5 : 1);
      }
      for (let i = fp0; i < np; i++) { const wt = tmpW[i - fp0]; pkW[i] = wt; const dev = pkP[i] - Math.round(pkP[i]); tr += wt * Math.cos(2 * Math.PI * dev); ti += wt * Math.sin(2 * Math.PI * dev); }
      if ((f & 255) === 0) prog(f / Fc);
    }
    const tuning = Math.atan2(ti, tr) / (2 * Math.PI); // halvtoner
    const chro = new Float32Array(Fc * 12);
    for (let i = 0; i < np; i++) {
      const p = pkP[i] - tuning, rp = Math.round(p), d = p - rp, c = Math.cos(Math.PI * d);
      chro[pkF[i] * 12 + ((rp % 12) + 12) % 12] += pkW[i] * c * c;
    }
    return { chro, Fc, tuning, n2, h2 };
  }
  function gridChroma(chro, Fc, sr, n2, h2, G, M, out) {
    for (let m = 0; m < M; m++) {
      const fa = Math.max(0, Math.floor(((m * G - 0.75) * sr - n2 / 2) / h2)), fb = Math.min(Fc - 1, Math.ceil((((m + 1) * G + 0.75) * sr - n2 / 2) / h2));
      let s = 0; for (let f = fa; f <= fb; f++) for (let k = 0; k < 12; k++) { out[m * 12 + k] += chro[f * 12 + k]; s += chro[f * 12 + k]; }
      if (s > 1e-6) for (let k = 0; k < 12; k++) out[m * 12 + k] /= s; else for (let k = 0; k < 12; k++) out[m * 12 + k] = 0;
    }
    return out;
  }
  // Ackordföljd: 24 treklanger + "inget ackord", utjämnad med Viterbi så att ackord inte fladdrar.
  function chordsFromGrid(g, M) {
    const NS = 25, sc = new Float32Array(M * NS), bp = new Int8Array(M * NS), cur = new Float32Array(NS), nxt = new Float32Array(NS), PEN = 0.05;
    for (let m = 0; m < M; m++) {
      const o = m * 12; let any = 0; for (let k = 0; k < 12; k++) any += g[o + k];
      for (let r = 0; r < 12; r++) {
        const c0 = g[o + r], m3 = g[o + (r + 3) % 12], M3 = g[o + (r + 4) % 12], c5 = g[o + (r + 7) % 12];
        sc[m * NS + r] = c0 + M3 + 0.9 * c5 - 0.6 * m3; sc[m * NS + 12 + r] = c0 + m3 + 0.9 * c5 - 0.6 * M3;
      }
      sc[m * NS + 24] = any > 0 ? 0.36 : 1;
    }
    for (let s = 0; s < NS; s++) cur[s] = sc[s];
    for (let m = 1; m < M; m++) {
      let bs = 0; for (let s = 1; s < NS; s++) if (cur[s] > cur[bs]) bs = s;
      for (let s = 0; s < NS; s++) { if (cur[s] >= cur[bs] - PEN) { nxt[s] = cur[s] + sc[m * NS + s]; bp[m * NS + s] = s; } else { nxt[s] = cur[bs] - PEN + sc[m * NS + s]; bp[m * NS + s] = bs; } }
      cur.set(nxt);
    }
    const out = new Int8Array(M); let s = 0; for (let k = 1; k < NS; k++) if (cur[k] > cur[s]) s = k;
    for (let m = M - 1; m >= 0; m--) { out[m] = s === 24 ? -1 : s; s = bp[m * NS + s]; }
    return out;
  }
  const MODES = [
    { n: 'dur', iv: [0, 2, 4, 5, 7, 9, 11], minor: false }, { n: 'mixolydisk', iv: [0, 2, 4, 5, 7, 9, 10], minor: false }, { n: 'lydisk', iv: [0, 2, 4, 6, 7, 9, 11], minor: false },
    { n: 'moll', iv: [0, 2, 3, 5, 7, 8, 10], minor: true }, { n: 'dorisk', iv: [0, 2, 3, 5, 7, 9, 10], minor: true }, { n: 'frygisk', iv: [0, 1, 3, 5, 7, 8, 10], minor: true }, { n: 'harmonisk moll', iv: [0, 2, 3, 5, 7, 8, 11], minor: true }
  ];
  // Skala: vilken sjutonsskala kring tonartens grundton som rymmer mest av låtens toner.
  function scaleOf(ch, key) {
    let tot = 0; for (let k = 0; k < 12; k++) tot += ch[k];
    let best = null;
    for (const md of MODES) { if (md.minor !== key.minor) continue; let e = 0, mask = 0; for (const iv of md.iv) { const pc = (key.tonic + iv) % 12; e += ch[pc]; mask |= 1 << pc; } const share = tot > 0 ? e / tot : 0; if (!best || share > best.share + (best.n === 'dur' || best.n === 'moll' ? 0.015 : 0)) best = { n: md.n, mask, share }; }
    return { name: NOTE[key.tonic] + ' ' + best.n, mode: best.n, mask: best.mask, share: best.share };
  }
  function localScale(g, m0, m1) {
    const ch = new Float64Array(12); for (let m = m0; m <= m1; m++) for (let k = 0; k < 12; k++) ch[k] += g[m * 12 + k];
    const key = keyFromChroma(ch), sc = scaleOf(ch, key);
    return { mask: sc.mask, name: sc.name, tonic: key.tonic, minor: key.minor };
  }
  // ---- omsampling med rationellt förhållande (ut = in * L / M), Kaiser-fönstrad sinc
  const RST = {};
  function resample(x, L, M) {
    const key = L + '/' + M; let T = RST[key];
    if (!T) {
      const sc = Math.max(1, M / L), hl = Math.ceil(16 * sc), K = 2 * hl, fc = 0.94 * Math.min(1, L / M), beta = 8.6, h = new Float32Array(L * K);
      const i0 = v => { let a = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (v / (2 * k)) * (v / (2 * k)); a += t; } return a; }, ib = i0(beta);
      for (let p = 0; p < L; p++) { const fr = p / L; let sum = 0; for (let k = 0; k < K; k++) { const xk = (k - (hl - 1)) - fr, r = xk / hl, w = Math.abs(r) < 1 ? i0(beta * Math.sqrt(1 - r * r)) / ib : 0, v = (xk === 0 ? fc : Math.sin(Math.PI * fc * xk) / (Math.PI * xk)) * w; h[p * K + k] = v; sum += v; } for (let k = 0; k < K; k++) h[p * K + k] /= sum; }
      T = RST[key] = { hl, K, h };
    }
    const hl = T.hl, K = T.K, h = T.h, N = x.length, n = Math.floor(N * L / M), y = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const num = i * M, ip = Math.floor(num / L), ho = (num - ip * L) * K, b = ip - (hl - 1); let a = 0;
      if (b >= 0 && b + K <= N) for (let k = 0; k < K; k++) a += x[b + k] * h[ho + k];
      else for (let k = 0; k < K; k++) { const j = b + k; if (j >= 0 && j < N) a += x[j] * h[ho + k]; }
      y[i] = a;
    }
    return y;
  }
  // ---- rättning till taktrutnät: tidssträckning utan tonhöjdsändring (WSOLA) längs en tidskarta.
  // src/dst: stigande tider (s) i originalet och i den rättade låten. Anslag låses till sin exakta plats.
  function warp(chs, sr, src, dst, prog) {
    const nch = chs.length, n = chs[0].length, outLen = Math.round(dst[dst.length - 1] * sr), N = 2048, Hs = 1024, Dm = 4, R0 = 512, Nd = N / Dm;
    const mono = new Float32Array(n); if (nch > 1) { const a = chs[0], b = chs[1]; for (let i = 0; i < n; i++) mono[i] = 0.5 * (a[i] + b[i]); } else mono.set(chs[0]);
    const dl = Math.floor(n / Dm), dm = new Float32Array(dl); for (let i = 0; i < dl; i++) { const o = i * Dm; dm[i] = 0.25 * (mono[o] + mono[o + 1] + mono[o + 2] + mono[o + 3]); }
    const hopD = Hs / Dm, nh = Math.floor(dl / hopD), on = new Uint8Array(nh), E = new Float32Array(nh), Eh = new Float32Array(nh);
    for (let j = 0; j < nh; j++) { let a = 0, b = 0; const o = j * hopD; for (let i = 1; i < hopD; i++) { const v = dm[o + i], dv = v - dm[o + i - 1]; a += v * v; b += dv * dv; } E[j] = a; Eh[j] = b; }
    for (let j = 4; j < nh; j++) { const pe = (E[j - 1] + E[j - 2] + E[j - 3] + E[j - 4]) / 4, ph = (Eh[j - 1] + Eh[j - 2] + Eh[j - 3] + Eh[j - 4]) / 4; if ((E[j] > 2.2 * pe + 1e-6 && E[j] > 1e-4) || (Eh[j] > 2.8 * ph + 1e-7 && Eh[j] > 1e-5)) on[j] = 1; }
    const out = []; for (let c = 0; c < nch; c++) out.push(new Float32Array(outLen));
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
    let seg = 0; const last = dst.length - 2;
    const pos = o => { const t = o / sr; while (seg < last && t > dst[seg + 1]) seg++; while (seg > 0 && t < dst[seg]) seg--; const d = dst[seg + 1] - dst[seg], a = d > 0 ? (t - dst[seg]) / d : 0; return (src[seg] + a * (src[seg + 1] - src[seg])) * sr; };
    let prev = null, fr = 0;
    for (let o = -Hs; o < outLen; o += Hs, fr++) {
      const c0 = Math.round(pos(o)); let c = c0, R = R0;
      { const j = Math.floor((c0 + N / 4) / Hs); if ((j >= 0 && j < nh && on[j]) || (j + 1 < nh && j + 1 >= 0 && on[j + 1])) R = 0; }
      if (prev !== null && R >= Dm) {
        const tp = prev + Hs, ti = Math.floor(tp / Dm), ci = Math.floor(c0 / Dm), Rd = Math.floor(R / Dm);
        if (ti >= 0 && ti + Nd < dl && ci - Rd >= 0 && ci + Rd + Nd < dl) {
          let te = 0; for (let i = 0; i < Nd; i++) te += dm[ti + i] * dm[ti + i];
          if (te > 1e-7) {
            let bd = 0, bs = -1e9;
            for (let d = -Rd; d <= Rd; d++) { let cr = 0, nx = 1e-9; const b = ci + d; for (let i = 0; i < Nd; i++) { const v = dm[b + i]; cr += dm[ti + i] * v; nx += v * v; } const sc = cr / Math.sqrt(nx); if (sc > bs) { bs = sc; bd = d; } }
            const cr0 = (ci + bd) * Dm + (tp - ti * Dm); let bd2 = 0; bs = -1e9;
            for (let d = -4; d <= 4; d++) { const b = cr0 + d; if (b < 0 || b + N >= n || tp < 0 || tp + N >= n) continue; let cr = 0, nx = 1e-9; for (let i = 0; i < N; i += 2) { const v = mono[b + i]; cr += mono[tp + i] * v; nx += v * v; } const sc = cr / Math.sqrt(nx); if (sc > bs) { bs = sc; bd2 = d; } }
            c = Math.max(c0 - R, Math.min(c0 + R, cr0 + bd2));
          }
        }
      }
      for (let cc = 0; cc < nch; cc++) { const sr2 = chs[cc], dst2 = out[cc]; for (let i = 0; i < N; i++) { const oi = o + i, si = c + i; if (oi >= 0 && oi < outLen && si >= 0 && si < n) dst2[oi] += win[i] * sr2[si]; } }
      prev = c; if (prog && (fr & 1023) === 0) prog(Math.max(0, o / outLen));
    }
    return out;
  }
  function analyze(chs, sr, onProgress, opts) {
    const prog = onProgress || function () { };
    const n = chs[0].length, dur = n / sr;
    const x = new Float32Array(n);
    if (chs.length > 1) { const a = chs[0], b = chs[1]; for (let i = 0; i < n; i++) x[i] = 0.5 * (a[i] + b[i]); } else x.set(chs[0]);
    let peak = 0;
    for (const ch of chs) for (let i = 0; i < n; i++) { const v = ch[i] < 0 ? -ch[i] : ch[i]; if (v > peak) peak = v; }
    // --- tystnad i början/slutet
    const tb = Math.round(0.05 * sr), nbk = Math.floor(n / tb), brms = new Float32Array(nbk); let bmax = 0;
    for (let b = 0; b < nbk; b++) { let a = 0; const o = b * tb; for (let i = 0; i < tb; i++) a += x[o + i] * x[o + i]; brms[b] = Math.sqrt(a / tb); if (brms[b] > bmax) bmax = brms[b]; }
    const thr = Math.max(Math.pow(10, -66 / 20), bmax * Math.pow(10, -48 / 20));
    let b0 = 0, b1 = nbk - 1; while (b0 < nbk && brms[b0] < thr) b0++; while (b1 > b0 && brms[b1] < thr) b1--;
    if (b0 >= nbk) { b0 = 0; b1 = Math.max(0, nbk - 1); }
    const ts0 = Math.max(0, b0 * 0.05 - 0.02), te0 = Math.min(dur, (b1 + 1) * 0.05 + 0.05);
    // Var ljudet faktiskt börjar och slutar: mätt mot låtens normala nivå, så att brus, svaga intoningar och långa
    // efterklangssvansar inte räknas som att låten spelar.
    let ts = ts0, te = te0;
    { const act = []; for (let b = b0; b <= b1; b++) act.push(brms[b]); const bodyR = median(act);
      const tS = Math.max(thr, bodyR * Math.pow(10, -30 / 20)), tE = Math.max(thr, bodyR * Math.pow(10, -38 / 20));
      let s0 = b0; while (s0 < b1 && !(brms[s0] >= tS && brms[Math.min(b1, s0 + 1)] >= tS * 0.5)) s0++;
      let s1 = b1; while (s1 > s0 && brms[s1] < tE) s1--;
      if (s1 - s0 > 40) { ts = Math.max(ts0, s0 * 0.05 - 0.02); te = Math.min(te0, (s1 + 1) * 0.05 + 0.05); } }
    prog(0.05);
    const lufs = loudness(chs, sr);
    const g = lufs > -69 ? Math.pow(10, (-18 - lufs) / 20) : 1; // normalisering för särdragen
    prog(0.12);

    // --- STFT 1: anslag, energi
    const n1 = 1024, h1 = 256, p1 = getPlan(n1), fps = sr / h1;
    const F = Math.max(1, Math.floor((n - n1) / h1) + 1);
    const NB = 36, edges = [];
    { let last = 0; for (let b = 0; b <= NB; b++) { let e = Math.round(Math.exp(Math.log(1) + (Math.log(n1 / 2) - Math.log(1)) * b / NB)); if (e <= last) e = last + 1; edges.push(e); last = e; } }
    let lowBands = 0; while (lowBands < NB && edges[lowBands + 1] * sr / n1 <= 170) lowBands++;
    const lowBin = Math.max(1, Math.floor(150 * n1 / sr));
    const flux = new Float32Array(F), lflux = new Float32Array(F), fpow = new Float32Array(F), flow = new Float32Array(F), fcen = new Float32Array(F);
    const prev = new Float64Array(NB), cur = new Float64Array(NB);
    for (let f = 0; f < F; f++) {
      const o = f * h1, re = p1.re, im = p1.im, w = p1.win;
      for (let i = 0; i < n1; i++) { re[i] = x[o + i] * w[i] * g; im[i] = 0; }
      fft(p1);
      let tot = 0, low = 0, cen = 0;
      for (let b = 0; b < NB; b++) cur[b] = 0;
      let b = 0;
      for (let k = 1; k < n1 / 2; k++) {
        const pw = re[k] * re[k] + im[k] * im[k], mg = Math.sqrt(pw);
        tot += pw; if (k <= lowBin) low += pw; cen += pw * k;
        while (b < NB - 1 && k >= edges[b + 1]) b++;
        cur[b] += mg;
      }
      let fl = 0, lf = 0;
      for (let bb = 0; bb < NB; bb++) { const c = Math.log1p(cur[bb]); const d = c - prev[bb]; if (f > 0 && d > 0) { fl += d; if (bb < lowBands) lf += d; } prev[bb] = c; }
      flux[f] = fl; lflux[f] = lf; fpow[f] = tot; flow[f] = tot > 0 ? low / tot : 0; fcen[f] = tot > 0 ? cen / tot * sr / n1 : 0;
      if ((f & 2047) === 0) prog(0.12 + 0.33 * f / F);
    }
    const ft = f => (f * h1 + n1 / 2) / sr;
    const fOf = t => Math.max(0, Math.min(F - 1, Math.round((t * sr - n1 / 2) / h1)));
    const f0 = fOf(ts), f1 = fOf(te);
    // anslagskurva: flux minus lokalt medel
    function onsetEnv(src) {
      const half = Math.round(0.5 * fps), cs = new Float64Array(F + 1), o = new Float32Array(F);
      for (let i = 0; i < F; i++) cs[i + 1] = cs[i] + src[i];
      let ss = 0, cnt = 0;
      for (let i = 0; i < F; i++) { const a = Math.max(0, i - half), b = Math.min(F, i + half + 1); const v = src[i] - (cs[b] - cs[a]) / (b - a); o[i] = v > 0 ? v : 0; if (i >= f0 && i <= f1) { ss += o[i] * o[i]; cnt++; } }
      const sd = Math.sqrt(ss / Math.max(1, cnt)) || 1;
      for (let i = 0; i < F; i++) o[i] /= sd;
      o.sd = sd;
      return o;
    }
    const hfl = new Float32Array(F); for (let i = 0; i < F; i++) hfl[i] = flux[i] - lflux[i];
    const env = onsetEnv(flux), lenv = onsetEnv(lflux), henv = onsetEnv(hfl), onsetStd = env.sd;
    prog(0.47);

    // --- tempo
    function acf(a, b, maxLag) { // normaliserad autokovarians över env[a..b)
      const r = new Float64Array(maxLag + 1); let r0 = 0, mu = 0; const N = b - a;
      for (let i = a; i < b; i++) mu += env[i]; mu /= Math.max(1, N);
      for (let i = a; i < b; i++) { const v = env[i] - mu; r0 += v * v; }
      if (r0 <= 1e-9) return r;
      for (let l = 1; l <= maxLag; l++) { let s = 0; const e = b - l; for (let i = a; i < e; i++) s += (env[i] - mu) * (env[i + l] - mu); r[l] = s / r0 * N / Math.max(1, N - l); }
      return r;
    }
    const ri = (r, l) => { if (l >= r.length - 1) return 0; const i = Math.floor(l), fr = l - i; return r[i] * (1 - fr) + r[i + 1] * fr; };
    const lagMax = Math.ceil(60 * fps / 50), lagMaxAll = Math.min(f1 - f0 - 2, lagMax * 4 + 4);
    let bpm = 0, lag0 = 0, tclass = 'free', sal = 0, drift = 0;
    let beats = new Float32Array(0), downPhase = 0, downConf = 0, curve = [], bpmExact = 0;
    if (lagMaxAll > lagMax) {
      const r = acf(f0, f1 + 1, lagMaxAll);
      let bs = -1;
      for (let bp = 50; bp <= 210; bp += 0.25) {
        const l = 60 * fps / bp;
        const comb = ri(r, l) + 0.5 * ri(r, 2 * l) + 0.33 * ri(r, 3 * l) + 0.25 * ri(r, 4 * l);
        const pr = Math.exp(-0.5 * Math.pow(Math.log2(bp / 118) / 0.7, 2));
        const s = comb * pr; if (s > bs) { bs = s; lag0 = l; }
      }
      // 3:2-förväxling: om lag/3 och 2*lag/3 båda är starka är den riktiga pulsen 2*lag/3
      { const l2 = lag0 * 2 / 3; if (60 * fps / l2 <= 215 && ri(r, l2) > ri(r, lag0) * 1.05 && ri(r, lag0 / 3) > 0.5 * ri(r, lag0)) lag0 = l2; }
      // förfina via 4:e övertonen
      for (const m of [4, 2, 1]) {
        const c = Math.round(lag0 * m); if (c + 4 >= r.length) continue;
        let bk = c, bv = -1; for (let k = c - 3 * m; k <= c + 3 * m; k++) if (k > 1 && k < r.length - 1 && r[k] > bv) { bv = r[k]; bk = k; }
        if (bk > 1 && bk < r.length - 1) { const d = r[bk - 1] - 2 * r[bk] + r[bk + 1]; const off = d < 0 ? 0.5 * (r[bk - 1] - r[bk + 1]) / d : 0; lag0 = (bk + Math.max(-1, Math.min(1, off))) / m; break; }
      }
      bpm = 60 * fps / lag0;
      // lokal tempokurva
      const W = Math.round(10 * fps), hop = Math.round(2.5 * fps), wins = [];
      for (let a = f0; a + W <= f1 + 1; a += hop) {
        const hi = Math.ceil(lag0 * 1.12) + 2, rl = acf(a, a + W, hi);
        let bk = 0, bv = -1; for (let k = Math.max(2, Math.floor(lag0 * 0.88)); k <= Math.min(hi - 1, Math.ceil(lag0 * 1.12)); k++) if (rl[k] > bv) { bv = rl[k]; bk = k; }
        let l = bk; if (bk > 1 && bk < hi) { const d = rl[bk - 1] - 2 * rl[bk] + rl[bk + 1]; if (d < 0) l = bk + Math.max(-1, Math.min(1, 0.5 * (rl[bk - 1] - rl[bk + 1]) / d)); }
        let e = 0; for (let i = a; i < a + W; i++) e += fpow[i];
        wins.push({ c: a + W / 2, lag: l, sal: Math.max(0, bv), pw: e / W });
      }
      if (wins.length) {
        const mp = median(wins.map(w => w.pw));
        const act = wins.filter(w => w.pw > mp * 0.05);
        sal = median(act.map(w => w.sal));
        const good = act.filter(w => w.sal >= 0.5 * sal && w.sal > 0.05);
        if (good.length >= 2) {
          const lg = good.map(w => Math.log2(w.lag)); const md = median(lg);
          drift = 1.4826 * median(lg.map(v => Math.abs(v - md)));
          const srt = lg.slice().sort((p, q) => p - q);
          const spread = srt[Math.floor(0.9 * (srt.length - 1))] - srt[Math.floor(0.1 * (srt.length - 1))];
          drift = Math.max(drift, spread / 2.56);
        }
        curve = wins.map(w => ({ t: ft(w.c), bpm: 60 * fps / w.lag, sal: w.sal }));
      } else sal = Math.max(0, ri(r, lag0));
      // --- taktslag (dynamisk programmering)
      const P = new Float32Array(F).fill(lag0);
      if (wins.length >= 3) {
        const ok = wins.map(w => (w.sal >= 0.5 * sal && w.sal > 0.05) ? w.lag : lag0);
        const sm = ok.map((v, i) => median([ok[Math.max(0, i - 1)], v, ok[Math.min(ok.length - 1, i + 1)]]));
        for (let i = 0; i < F; i++) {
          const pos = (i - wins[0].c) / hop;
          const k = Math.max(0, Math.min(wins.length - 1, Math.floor(pos))), k2 = Math.min(wins.length - 1, k + 1), fr = Math.max(0, Math.min(1, pos - k));
          P[i] = sm[k] * (1 - fr) + sm[k2] * fr;
        }
      }
      const ls = new Float32Array(F);
      for (let i = 1; i < F - 1; i++) ls[i] = 0.25 * env[i - 1] + 0.5 * env[i] + 0.25 * env[i + 1];
      const cum = new Float32Array(F), back = new Int32Array(F).fill(-1), tight = 100;
      for (let i = f0; i <= f1; i++) {
        const p = P[i], lo = Math.max(f0, Math.round(i - 2 * p)), hi = Math.min(i - 1, Math.round(i - p / 2));
        let bv = 0, bk = -1;
        for (let t = lo; t <= hi; t++) { const lg = Math.log((i - t) / p); const v = cum[t] - tight * lg * lg; if (v > bv) { bv = v; bk = t; } }
        cum[i] = ls[i] + bv; back[i] = bk;
      }
      let last = f1, lv = -1; for (let i = Math.max(f0, Math.round(f1 - 2 * P[f1])); i <= f1; i++) if (cum[i] > lv) { lv = cum[i]; last = i; }
      const bf = []; for (let i = last; i >= 0; i = back[i]) { bf.push(i); if (back[i] < 0) break; }
      bf.reverse();
      // kapa svaga slag i kanterna
      if (bf.length > 4) {
        let ss = 0; for (const i of bf) ss += ls[i] * ls[i];
        const th = 0.5 * Math.sqrt(ss / bf.length) * 0.5;
        let a = 0, b = bf.length - 1; while (a < b && ls[bf[a]] < th) a++; while (b > a && ls[bf[b]] < th) b--;
        const kept = bf.slice(a, b + 1);
        // delbildsprecision: parabel runt toppen
        beats = new Float32Array(kept.length);
        for (let j = 0; j < kept.length; j++) {
          let i = kept[j]; let bi = i; for (let k = i - 1; k <= i + 1; k++) if (k > 0 && k < F - 1 && env[k] > env[bi]) bi = k;
          let off = 0; if (bi > 0 && bi < F - 1) { const d = env[bi - 1] - 2 * env[bi] + env[bi + 1]; if (d < 0) off = Math.max(-0.5, Math.min(0.5, 0.5 * (env[bi - 1] - env[bi + 1]) / d)); }
          beats[j] = ((bi + off) * h1 + n1 / 2) / sr;
        }
      }
      if (opts && opts.beats) { beats = opts.beats; bpm = opts.bpm; bpmExact = opts.bpm; }
      // Ligger slagen på taktslaget eller mittemellan? Bastrumma och bas slår på slaget: om basanslagen är klart
      // starkare mitt emellan de funna slagen har spåraren låst på motslaget, och rutnätet flyttas ett halvt slag.
      if (beats.length >= 16 && !(opts && opts.beats)) {
        const pk = (arr, t) => { const fi = fOf(t); let m = 0; for (let k = fi - 2; k <= fi + 2; k++) if (k >= 0 && k < F && arr[k] > m) m = arr[k]; return m; };
        let on = 0, off = 0; for (let j = 0; j + 1 < beats.length; j++) { on += pk(lenv, beats[j]); off += pk(lenv, 0.5 * (beats[j] + beats[j + 1])); }
        if (off > 1.6 * on && off > 0.3 * beats.length) { const nb = new Float32Array(beats.length - 1); for (let j = 0; j + 1 < beats.length; j++) nb[j] = 0.5 * (beats[j] + beats[j + 1]); beats = nb; }
      }
      if (beats.length >= 8 && !(opts && opts.beats)) {
        const fit = linfit(beats), d = []; for (let i = 1; i < beats.length; i++) d.push(beats[i] - beats[i - 1]);
        const medp = median(d);
        bpmExact = (fit.rms < 0.03 && Math.abs(fit.b / medp - 1) < 0.01) ? 60 / fit.b : 60 / medp;
        if (Math.abs(bpmExact / bpm - 1) < 0.06) bpm = bpmExact;
      }
      tclass = (sal < 0.11 || beats.length < 8) ? 'free' : (drift < 0.012 ? 'steady' : 'drift');
      if (opts && opts.beats) { tclass = 'steady'; drift = 0; bpm = opts.bpm; if (opts.sal) sal = Math.max(sal, opts.sal); }
    }
    prog(0.6);

    const cp = chromaPass(x, n, sr, g, p => prog(0.6 + 0.3 * p)), chro = cp.chro, Fc = cp.Fc, tuning = cp.tuning, n2 = cp.n2, h2 = cp.h2;
    const gch = new Float64Array(12);
    const c0 = Math.max(0, Math.floor((ts * sr - n2 / 2) / h2)), c1 = Math.min(Fc - 1, Math.ceil((te * sr - n2 / 2) / h2));
    for (let f = c0; f <= c1; f++) for (let k = 0; k < 12; k++) gch[k] += chro[f * 12 + k];
    const key = keyFromChroma(gch);
    key.tuning = Math.round(tuning * 100);

    // --- taktens etta (heuristik: basanslag + harmoniskt byte)
    if (beats.length >= 16) {
      const zl = new Float32Array(beats.length), zc = new Float32Array(beats.length);
      const cAt = (t, out) => { const f = Math.max(0, Math.min(Fc - 1, Math.round((t * sr - n2 / 2) / h2))); let s = 0; for (let k = 0; k < 12; k++) { out[k] = chro[f * 12 + k]; s += out[k]; } if (s > 0) for (let k = 0; k < 12; k++) out[k] /= s; };
      const ca = new Float32Array(12), cb = new Float32Array(12);
      for (let j = 0; j < beats.length; j++) {
        const fi = fOf(beats[j]); let m = 0; for (let k = fi - 2; k <= fi + 2; k++) if (k >= 0 && k < F && lenv[k] > m) m = lenv[k]; zl[j] = m;
        const per = j + 1 < beats.length ? beats[j + 1] - beats[j] : beats[j] - beats[j - 1];
        cAt(beats[j] - per * 0.5, ca); cAt(beats[j] + per * 0.5, cb); let d = 0; for (let k = 0; k < 12; k++) d += Math.abs(ca[k] - cb[k]); zc[j] = d;
      }
      const zn = a => { let m = 0, s = 0; for (const v of a) m += v; m /= a.length; for (const v of a) s += (v - m) * (v - m); s = Math.sqrt(s / a.length) || 1; return a.map(v => (v - m) / s); };
      const a = zn(zl), b = zn(zc), S = [0, 0, 0, 0], C = [0, 0, 0, 0];
      for (let j = 0; j < beats.length; j++) { S[j % 4] += a[j] + b[j]; C[j % 4]++; }
      // virveln (mellan- och diskantanslag) ligger normalt på 2 och 4: ettan kan då bara vara ett slag av den andra pariteten
      let sn = [0, 0]; for (let j = 0; j < beats.length; j++) { const fi = fOf(beats[j]); let m = 0; for (let k = fi - 2; k <= fi + 2; k++) if (k >= 0 && k < F && henv[k] > m) m = henv[k]; sn[j % 2] += m; }
      const back = sn[0] > 1.25 * sn[1] ? 0 : sn[1] > 1.25 * sn[0] ? 1 : -1;
      let bv = -1e9, sv = -1e9; for (let q = 0; q < 4; q++) { if (back >= 0 && q % 2 === back) continue; const v = S[q] / Math.max(1, C[q]); if (v > bv) { sv = bv; bv = v; downPhase = q; } else if (v > sv) sv = v; }
      downConf = bv - sv;
    }
    prog(0.93);

    // --- rutnät 0,5 s för mixplaneringen
    const G = 0.5, M = Math.max(1, Math.ceil(dur / G));
    const pw = new Float32Array(M), den = new Float32Array(M), low = new Float32Array(M), bri = new Float32Array(M), gchr = new Float32Array(M * 12);
    const gs = Math.round(G * sr);
    for (let m = 0; m < M; m++) { let a = 0; const o = m * gs, e = Math.min(n, o + gs); for (let i = o; i < e; i++) a += x[i] * x[i]; pw[m] = e > o ? a / (e - o) * g * g : 0; }
    { const cnt = new Float32Array(M), lw = new Float32Array(M); for (let f = 0; f < F; f++) { const m = Math.min(M - 1, Math.floor(ft(f) / G)); den[m] += env[f]; cnt[m]++; low[m] += flow[f] * fpow[f]; bri[m] += fcen[f] * fpow[f]; lw[m] += fpow[f]; } for (let m = 0; m < M; m++) { if (cnt[m]) den[m] /= cnt[m]; if (lw[m] > 0) { low[m] /= lw[m]; bri[m] /= lw[m]; } } }
    gridChroma(chro, Fc, sr, n2, h2, G, M, gchr);
    const chords = chordsFromGrid(gchr, M), scale = scaleOf(gch, key), i0g = Math.floor(ts / G), i1g = Math.min(M - 1, Math.floor(te / G));
    const scaleHead = localScale(gchr, i0g, Math.min(i1g, i0g + 120)), scaleTail = localScale(gchr, Math.max(i0g, i1g - 120), i1g);
    // --- cue-punkter: var låten når full nivå (IN) och var den lämnar den (UT). Snäpps till taktens etta om låten har takt.
    let cueIn = ts, cueOut = te;
    { const i0c = Math.floor(ts / G), i1c = Math.min(M - 1, Math.floor(te / G)), sm = new Float32Array(M);
      for (let m = 0; m < M; m++) { let a = 0, c = 0; for (let k = m - 2; k <= m + 2; k++) if (k >= 0 && k < M) { a += pw[k]; c++; } sm[m] = a / c; }
      const body = median(pw.subarray(i0c, i1c + 1)) || 1e-9, th = body * 0.316, len = te - ts;
      for (let m = i0c; m <= i1c; m++) if (sm[m] >= th) { let c = 0, k2 = 0; for (let k = m; k <= Math.min(i1c, m + 15); k++) { k2++; if (sm[k] >= th * 0.5) c++; } if (c >= 0.8 * k2) { cueIn = m * G; break; } }
      for (let m = i1c; m >= i0c; m--) if (sm[m] >= th) { let c = 0, k2 = 0; for (let k = m; k >= Math.max(i0c, m - 15); k--) { k2++; if (sm[k] >= th * 0.5) c++; } if (c >= 0.8 * k2) { cueOut = (m + 1) * G; break; } }
      if (cueIn - ts < 2 || cueIn - ts > 0.4 * len) cueIn = ts; if (te - cueOut < 2 || te - cueOut > 0.4 * len) cueOut = te;
      if (beats.length >= 16 && tclass !== 'free') {
        const snap = t => { let bj = -1, bd = 1e9; for (let j = downPhase; j < beats.length; j += 4) { const d = Math.abs(beats[j] - t); if (d < bd) { bd = d; bj = j; } } return bj >= 0 && bd < 2.2 * 60 / bpm ? beats[bj] : t; };
        if (cueIn > ts) cueIn = Math.max(ts, snap(cueIn)); if (cueOut < te) cueOut = Math.min(te, snap(cueOut));
      } }
    // --- struktur: takter, kick per takt, fraser (8 takter), sektioner och masterfade i början/slutet
    let struct = null;
    if (beats.length >= 32 && tclass !== 'free') {
      const bt = [], pk = (src, t) => { const fi = fOf(t); let m = 0; for (let k = fi - 2; k <= fi + 2; k++) if (k >= 0 && k < F && src[k] > m) m = src[k]; return m; };
      for (let j = downPhase; j + 4 < beats.length; j += 4) bt.push(beats[j]);
      if (bt.length >= 8) bt.push(beats[Math.min(beats.length - 1, downPhase + 4 * bt.length)]);
      const NBar = bt.length - 1, kick = new Float32Array(NBar), lowE = new Float32Array(NBar), lvl = new Float32Array(NBar), hiE = new Float32Array(NBar);
      for (let k = 0; k < NBar; k++) {
        const j0 = downPhase + 4 * k; let on = 0, off = 0;
        for (let q = 0; q < 4; q++) { const t0 = beats[j0 + q], t1 = beats[j0 + q + 1] || (t0 + 60 / bpm); on += pk(lenv, t0); off += pk(lenv, 0.5 * (t0 + t1)); }
        const fa = fOf(bt[k]), fb = Math.max(fa + 1, fOf(bt[k + 1])); let le = 0, te2 = 0, he = 0;
        for (let f = fa; f < fb; f++) { le += flow[f] * fpow[f]; te2 += fpow[f]; he += fpow[f] * Math.min(1, fcen[f] / 6000); }
        kick[k] = on / 4 - 0.5 * off / 4; lowE[k] = le / (fb - fa); lvl[k] = te2 / (fb - fa); hiE[k] = he / (fb - fa);
      }
      const srt = a => Float32Array.from(a).sort(), q = (a, p) => { const b = srt(a); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
      const kRef = q(kick, 0.8) || 1, lRef = q(lowE, 0.7) || 1e-9, vRef = q(lvl, 0.6) || 1e-9;
      const kOn = new Uint8Array(NBar); for (let k = 0; k < NBar; k++) kOn[k] = kick[k] > 0.42 * kRef && lowE[k] > 0.12 * lRef ? 1 : 0;
      // enstaka avvikande takter (fills) räknas inte som byten
      for (let k = 1; k + 1 < NBar; k++) if (kOn[k - 1] === kOn[k + 1] && kOn[k] !== kOn[k - 1]) kOn[k] = kOn[k - 1];
      const db = v => 10 * Math.log10(v + 1e-12);
      // masterfade: takterna i början/slutet som ligger klart under låtens normala nivå
      let fadeIn = 0, fadeOut = NBar; const vRefDb = db(vRef);
      // en fade är en jämn nivåramp, inte ett lugnt intro: varje takt klart starkare än den före
      while (fadeIn < 6 && fadeIn + 1 < NBar && db(lvl[fadeIn]) < vRefDb - 3 && db(lvl[fadeIn + 1]) - db(lvl[fadeIn]) > 1.2) fadeIn++;
      while (NBar - fadeOut < 6 && fadeOut > 1 && db(lvl[fadeOut - 1]) < vRefDb - 1.5 && (fadeOut === NBar || db(lvl[fadeOut - 2]) - db(lvl[fadeOut - 1]) > 0.8)) fadeOut--;
      { const tEnd = te0, tSt = ts0; while (fadeOut > 1 && bt[fadeOut] > tEnd + 0.01) fadeOut--; while (fadeIn < NBar - 1 && bt[fadeIn] < tSt - 0.01) fadeIn++; }
      // frasgrid: offset (0..7) där förändringarna i kick, bas, nivå och diskant hamnar
      const chg = new Float32Array(NBar + 1);
      for (let k = 1; k < NBar; k++) chg[k] = 2 * Math.abs(kOn[k] - kOn[k - 1]) + Math.abs(db(lowE[k] + 1e-3 * lRef) - db(lowE[k - 1] + 1e-3 * lRef)) / 6 + Math.abs(db(hiE[k] + 1e-12) - db(hiE[k - 1] + 1e-12)) / 4 + Math.abs(db(lvl[k]) - db(lvl[k - 1])) / 3;
      let po = 0, pb = -1; for (let o = 0; o < 8; o++) { let sc = 0, c = 0; for (let k = o; k < NBar; k += 8) { if (k > 0) sc += chg[k]; c++; } sc /= Math.max(1, c); if (sc > pb) { pb = sc; po = o; } }
      // sektioner: frasgränser där kick eller nivå ändras
      const bnd = [0]; for (let k = po; k < NBar; k += 8) if (k > 0) bnd.push(k); bnd.push(NBar);
      const secs = []; for (let i = 0; i + 1 < bnd.length; i++) { const a0 = bnd[i], a1 = bnd[i + 1]; if (a1 <= a0) continue; let kc = 0, lv = 0; for (let k = a0; k < a1; k++) { kc += kOn[k]; lv += lvl[k]; } secs.push({ b0: a0, b1: a1, kick: kc / (a1 - a0) >= 0.5 ? 1 : 0, lv: db(lv / (a1 - a0)) - vRefDb }); }
      // etiketter: intro, groove, break, uppbyggnad (build), drop, outro
      { const n = secs.length; let f = -1, l = -1; for (let i = 0; i < n; i++) if (secs[i].kick) { if (f < 0) f = i; l = i; }
        for (let i = 0; i < n; i++) { const x = secs[i]; let r = 0; const h = Math.max(1, (x.b1 - x.b0) >> 1); for (let k = x.b0; k < x.b1; k++) r += (k < x.b0 + h ? -1 : 1) * db(lvl[k] + hiE[k] * 4) / h; x.rise = r;
          x.label = f < 0 ? 'groove' : i < f ? 'intro' : i > l ? 'outro' : x.kick ? 'groove' : 'break'; }
        for (let i = 1; i < n; i++) if (secs[i].kick && !secs[i - 1].kick && i > f) { secs[i].label = 'drop'; const b = secs[i - 1]; if (b.label === 'break' && b.rise > 1.5) b.label = 'build'; for (let j = i + 1; j < n && secs[j].kick && secs[j].lv >= secs[i].lv - 1.5; j++) secs[j].label = 'drop'; }
        if (f >= 0 && secs[f].label === 'groove' && f > 0 && secs[f - 1].rise > 1.5) secs[f - 1].label = 'build'; }
      struct = { bars: Float32Array.from(bt), kOn, kick: Float32Array.from(kick, v => v / kRef), lowE: Float32Array.from(lowE, v => v / lRef), lvl: Float32Array.from(lvl, v => db(v) - vRefDb), phase: po, fadeIn, fadeOut, secs };
    }
    // intensitet (oberoende av inspelningsnivå)
    let fm = 0, cm = 0, cw = 0; for (let f = f0; f <= f1; f++) { fm += flux[f]; cm += fcen[f] * fpow[f]; cw += fpow[f]; }
    fm /= Math.max(1, f1 - f0 + 1); cm = cw > 0 ? cm / cw : 0;
    const NW = 1400, wave = new Float32Array(NW);
    for (let i = 0; i < NW; i++) { const a = Math.floor(i * n / NW), b = Math.max(a + 1, Math.floor((i + 1) * n / NW)); let m = 0; const st = Math.max(1, Math.floor((b - a) / 200)); for (let k = a; k < b; k += st) { const v = x[k] < 0 ? -x[k] : x[k]; if (v > m) m = v; } wave[i] = m; }
    // nivåkurva i 10 ms-steg (topp och RMS, rotkodade i 8 bitar) för vågformsvyerna
    const nb = Math.ceil(n * 100 / sr), wv = new Uint8Array(nb), wr = new Uint8Array(nb);
    for (let i = 0; i < nb; i++) { const a = Math.floor(i * sr / 100), b = Math.min(n, Math.floor((i + 1) * sr / 100)); let m = 0, e = 0; for (let k = a; k < b; k++) { const v = x[k], av = v < 0 ? -v : v; if (av > m) m = av; e += v * v; } wv[i] = Math.min(255, Math.round(Math.sqrt(m) * 255)); wr[i] = Math.min(255, Math.round(Math.sqrt(Math.sqrt(e / Math.max(1, b - a))) * 255)); }
    // anslagskurvan sparas (ca 86 rutor/s) så att planeraren kan lägga två låtars anslag mot varandra
    const oenv = new Uint8Array(F); for (let i = 0; i < F; i++) oenv[i] = Math.min(255, Math.round(env[i] * 28));
    const oenvL = new Uint8Array(F), oenvH = new Uint8Array(F); for (let i = 0; i < F; i++) { oenvL[i] = Math.min(255, Math.round(lenv[i] * 28)); oenvH[i] = Math.min(255, Math.round(henv[i] * 28)); }
    const ofps = fps, ooff = (n1 / 2) / sr;
    prog(1);
    return { struct, dur, ts, te, ts0, te0, cueIn, cueOut, peak, lufs, G, M, pw, den, low, bri, chroma: gchr, bpm, tclass, sal, drift, curve, beats, downPhase, downConf, key, chords, scale, scaleHead, scaleTail, fluxMean: fm, onsetStd, centroid: cm, wave, wv, wr, oenv, oenvL, oenvH, ofps, ooff, ver: 11 };
  }
  return { analyze, loudness, keyFromChroma, linfit, median, NOTE, chromaPass, gridChroma, chordsFromGrid, scaleOf, localScale, getPlan, fft, resample, warp };
})();


// BLONDA AMALGAMATE — stem-separering (HTDemucs v4 via ONNX Runtime). Körs i egen worker och i Node (tester).
// Snabb FFT som ersätter den långsamma i vendor-koden (samma gränssnitt).
function fft(realInput, imagInput) {
  const n = realInput.length, p = DSP.getPlan(n);
  p.re.set(realInput); if (imagInput) p.im.set(imagInput); else p.im.fill(0);
  DSP.fft(p);
  return { real: Float32Array.from(p.re), imag: Float32Array.from(p.im) };
}
var STEM = (function () {
  'use strict';
  const SRM = 44100, TL = Math.floor(7.8 * SRM), NAMES = ['drums', 'bass', 'other', 'vocals'];
  let ort = null, session = null;
  async function init(ortMod, modelBytes, eps) {
    ort = ortMod;
    session = await ort.InferenceSession.create(modelBytes, eps ? { executionProviders: eps } : undefined);
  }
  function maskToComplex(m) { // [1,S,C,Fr,T] med C = 2*kanaler (re, im omväxlande) -> komplex [1,S,C/2,Fr,T]
    const S = m.dims[1], C = m.dims[2], Fr = m.dims[3], T = m.dims[4], FT = Fr * T, Ch = C / 2, d = m.data;
    const re = new Float32Array(S * Ch * FT), im = new Float32Array(S * Ch * FT);
    for (let s = 0; s < S; s++) for (let c = 0; c < Ch; c++) {
      const o = (s * Ch + c) * FT, ir = (s * C + 2 * c) * FT, ii = ir + FT;
      re.set(d.subarray(ir, ir + FT), o); im.set(d.subarray(ii, ii + FT), o);
    }
    const shape = [1, S, Ch, Fr, T];
    return { real: { data: re, shape }, imag: { data: im, shape } };
  }
  async function inferSegment(seg) { // seg: Float32Array(2*TL) planar -> Float32Array(4*2*TL)
    const mix = { data: seg, shape: [1, 2, TL] };
    const mag = magnitude(spec(mix));
    const feeds = {}; feeds[session.inputNames[0]] = new ort.Tensor('float32', seg, [1, 2, TL]); feeds[session.inputNames[1]] = new ort.Tensor('float32', mag.data, mag.shape);
    const res = await session.run(feeds), oX = res[session.outputNames[0]], oT = res[session.outputNames[1]];
    const tf = ispec(maskToComplex(oX), TL).data, td = oT.data, out = new Float32Array(td.length);
    let bad = 0;
    for (let i = 0; i < out.length; i++) { const v = td[i] + tf[i]; if (v === v && v < 1e6 && v > -1e6) out[i] = v; else bad++; } // enstaka ogiltiga värden från modellen nollas (resten hamnar i "övrigt")
    STEM.bad = (STEM.bad || 0) + bad;
    return out;
  }
  // Separerar ett stereoavsnitt (44,1 kHz). Returnerar 4 stammar x 2 kanaler.
  async function separate(L, R, onProg) {
    const n = L.length, stride = Math.floor(0.75 * TL), out = [], sw = new Float32Array(n), wt = new Float32Array(TL);
    for (let s = 0; s < 8; s++) out.push(new Float32Array(n));
    const half = Math.floor(TL / 2); for (let i = 0; i < TL; i++) wt[i] = (i <= half ? i + 1 : TL - i) / (half + 1);
    const total = Math.max(1, Math.ceil(n / stride)); let k = 0;
    for (let off = 0; off < n; off += stride, k++) {
      const len = Math.min(TL, n - off), delta = TL - len, start = off - Math.floor(delta / 2), seg = new Float32Array(2 * TL);
      for (let i = 0; i < TL; i++) { const j = start + i; if (j >= 0 && j < n) { seg[i] = L[j]; seg[TL + i] = R[j]; } }
      const o = await inferSegment(seg), tr = Math.floor(delta / 2);
      for (let s = 0; s < 8; s++) { const dst = out[s], so = s * TL + tr; for (let t = 0; t < len; t++) dst[off + t] += wt[t] * o[so + t]; }
      for (let t = 0; t < len; t++) sw[off + t] += wt[t];
      if (onProg) onProg((k + 1) / total);
    }
    for (let s = 0; s < 8; s++) { const d = out[s]; for (let i = 0; i < n; i++) d[i] /= sw[i]; }
    return out; // [dL,dR,bL,bR,oL,oR,vL,vR]
  }
  // 44,1 -> 48 kHz (160/147), Kaiser-fönstrad sinc, 48 tappar.
  let RS = null;
  function rsTable() {
    if (RS) return RS;
    const P = 160, K = 48, hl = K / 2, beta = 9.0, h = new Float32Array(P * K);
    const i0 = x => { let s = 1, t = 1; for (let k = 1; k < 30; k++) { t *= (x / (2 * k)) * (x / (2 * k)); s += t; } return s; }, ib = i0(beta), fc = 0.96;
    for (let p = 0; p < P; p++) {
      const fr = p / P; let sum = 0;
      for (let k = 0; k < K; k++) { const x = (k - (hl - 1)) - fr, r = x / hl; const w = Math.abs(r) < 1 ? i0(beta * Math.sqrt(1 - r * r)) / ib : 0; const v = (x === 0 ? fc : Math.sin(Math.PI * fc * x) / (Math.PI * x)) * w; h[p * K + k] = v; sum += v; }
      for (let k = 0; k < K; k++) h[p * K + k] /= sum;
    }
    return (RS = { P, K, hl, h });
  }
  // Ger utsampel n0..n0+cnt-1 (48 kHz-index räknat från x[0] = tid 0).
  function resample48(x, n0, cnt) {
    const { P, K, hl, h } = rsTable(), y = new Float32Array(cnt), N = x.length;
    for (let i = 0; i < cnt; i++) {
      const num = (n0 + i) * 147, ip = Math.floor(num / P), ph = num - ip * P, ho = ph * K, b = ip - (hl - 1); let a = 0;
      if (b >= 0 && b + K <= N) for (let k = 0; k < K; k++) a += x[b + k] * h[ho + k];
      else for (let k = 0; k < K; k++) { const j = b + k; if (j >= 0 && j < N) a += x[j] * h[ho + k]; }
      y[i] = a;
    }
    return y;
  }
  // Ett fönster av en låt: L,R är 44,1 kHz med 'pre' samplar extra före fönstrets start (sammanhang åt modellen).
  // t0 = fönstrets starttid i låten (s, multipel av G), dur = längd (s). g = nivånormalisering från analysen.
  async function processWindow(L, R, pre, t0, dur, g, G, onProg) {
    const st = await separate(L, R, p => onProg && onProg(0.9 * p));
    const n = L.length, w0 = pre, wn = Math.min(n - pre, Math.round(dur * SRM));
    // "övrigt" räknas om som rest så att stammarna tillsammans blir exakt originalet
    for (let c = 0; c < 2; c++) { const mix = c ? R : L, d = st[c], b = st[2 + c], o = st[4 + c], v = st[6 + c]; for (let i = 0; i < n; i++) o[i] = mix[i] - d[i] - b[i] - v[i]; }
    const nF = Math.floor(wn / (G * SRM)), gs = Math.round(G * SRM), spw = new Float32Array(4 * nF);
    for (let s = 0; s < 4; s++) { const a = st[2 * s], b = st[2 * s + 1]; for (let m = 0; m < nF; m++) { let e = 0; const o = w0 + m * gs; for (let i = 0; i < gs; i++) { const x = 0.5 * (a[o + i] + b[o + i]); e += x * x; } spw[s * nF + m] = e / gs * g * g; } }
    // harmonisk kroma: bas + övrigt + sång, utan trummor
    const hn = Math.floor(wn / 2), hm = new Float32Array(hn);
    for (let i = 0; i < hn; i++) { const j = w0 + 2 * i; let a = 0; for (const s of [2, 3, 4, 5, 6, 7]) a += st[s][j] + (j + 1 < n ? st[s][j + 1] : 0); hm[i] = a * 0.25; }
    const cp = DSP.chromaPass(hm, hn, SRM / 2, g, () => { }), hch = DSP.gridChroma(cp.chro, cp.Fc, SRM / 2, cp.n2, cp.h2, G, nF, new Float32Array(nF * 12));
    if (onProg) onProg(0.94);
    // 48 kHz, 16 bit, ordning: trummor, bas, övrigt, sång (vänster, höger)
    const n48 = Math.floor(wn * 160 / 147) - 1, pcm = new Int16Array(n48 * 8), q0 = Math.ceil(w0 * 160 / 147);
    for (let s = 0; s < 8; s++) { const y = resample48(st[s], q0, n48); for (let i = 0; i < n48; i++) { const v = Math.round(y[i] * 32767); pcm[i * 8 + s] = v > 32767 ? 32767 : v < -32768 ? -32768 : v; } }
    if (onProg) onProg(1);
    return { nF, spw, hch, pcm, n48, lead: q0 * 147 / 160 - w0 }; // lead: delsampel-förskjutning (44,1 kHz-samplar)
  }
  return { init, separate, processWindow, resample48, NAMES, SRM, TL };
})();


// Worker för stem-separering. Laddar runtime och modell från sidans egna filer.
(function () {
  'use strict';
  /* ===== SEQ.3 (v460): HTDemucs on the device, from BLONDA AMALGAMATE's stem worker (STEM + DSP above unchanged).
     cmd init {base}: loads the runtime and the model (cached in IndexedDB after the first time), WebGPU when there is one.
     cmd sep {id, L, R, sr}: one window of a song -> drums, bass, other, vocals (L/R each) at the same rate; "other" is what is
     left (mix − drums − bass − vocals), so the four always add up to the window exactly. ===== */
  let base = '', ready = null, ep = '', db = null;
  const post = (m, tr) => self.postMessage(m, tr || []);
  function openDb() { return new Promise(res => { try { const r = indexedDB.open('blonda-seq3-stems', 1); r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('blobs')) d.createObjectStore('blobs'); }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); } catch (e) { res(null); } }); }
  const idbGet = key => new Promise(res => { if (!db) return res(null); try { const r = db.transaction('blobs').objectStore('blobs').get(key); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (e) { res(null); } });
  const idbPut = (key, val) => new Promise(res => { if (!db) return res(false); try { const tx = db.transaction('blobs', 'readwrite'); tx.objectStore('blobs').put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); } catch (e) { res(false); } });
  async function fetchParts(info, label, w0, w1) {
    const buf = new Uint8Array(info.size); let off = 0;
    for (const p of info.parts) {
      const r = await fetch(p.url || base + p.f); if (!r.ok) throw new Error('could not load ' + (p.url || p.f) + ' (' + r.status + ')');
      const a = new Uint8Array(await r.arrayBuffer()); buf.set(a.subarray(p.off, p.off + p.n), off); off += p.n;
      post({ type: 'load', p: w0 + (w1 - w0) * off / info.size, label });
    }
    if (off !== info.size) throw new Error('wrong size for ' + label);
    return buf;
  }
  async function init(m) {
    base = m.base; db = await openDb();
    const man = await (await fetch(base + 'rt/manifest.json')).json();
    const wasm = await fetchParts(man.wasm, 'runtime', 0.01, 0.12);
    let model = await idbGet('model:' + man.model.sha);
    if (!(model && model.byteLength === man.model.size)) {
      model = (await fetchParts(man.model, 'model', 0.12, 0.9)).buffer;
      /* the model comes from the internet the first time: it must be exactly the file the app was tested with */
      if (man.model.sha256 && self.crypto && crypto.subtle) { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', model))].map(b => b.toString(16).padStart(2, '0')).join(''); if (h !== man.model.sha256) throw new Error('the downloaded stem model is not the expected file'); }
      idbPut('model:' + man.model.sha, model);
    }
    const ort = await import(base + man.ort);
    ort.env.wasm.numThreads = 1; ort.env.wasm.proxy = false; ort.env.wasm.wasmPaths = { mjs: base + man.glue }; ort.env.wasm.wasmBinary = wasm.buffer; ort.env.logLevel = 'error';
    let gpu = false;
    try { gpu = !m.forceCpu && !!(self.navigator && navigator.gpu) && !!(await navigator.gpu.requestAdapter()); } catch (e) { gpu = false; }
    const bytes = new Uint8Array(model);
    if (gpu) { try { await STEM.init(ort, bytes, ['webgpu']); ep = 'webgpu'; } catch (e) { gpu = false; } }
    if (!gpu) { await STEM.init(ort, bytes, ['wasm']); ep = 'wasm'; }
    post({ type: 'ready', ep });
  }
  self.onmessage = async e => {
    const m = e.data;
    try {
      if (m.cmd === 'init') { ready = init(m); await ready; }
      else if (m.cmd === 'sep') {
        await ready;
        const r48 = m.sr === 48000; let L = m.L, R = m.R;
        if (r48) { L = DSP.resample(L, 147, 160); R = DSP.resample(R, 147, 160); }
        else if (m.sr !== 44100) throw new Error('stems need 44.1 or 48 kHz audio');
        const st = await STEM.separate(L, R, p => post({ type: 'prog', id: m.id, p }));
        const n = L.length;
        for (let c = 0; c < 2; c++) { const mix = c ? R : L, d = st[c], b = st[2 + c], o = st[4 + c], v = st[6 + c]; for (let i = 0; i < n; i++) o[i] = mix[i] - d[i] - b[i] - v[i]; }
        const out = st.map(a => r48 ? DSP.resample(a, 160, 147) : a);
        post({ type: 'done', id: m.id, st: out }, out.map(a => a.buffer));
      }
    } catch (err) { post({ type: 'error', cmd: m.cmd, id: m.id, message: String(err && err.message || err) }); }
  };
})();
