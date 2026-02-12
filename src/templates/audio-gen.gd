# audio_gen.gd — Procedural sound effect generator
# Usage: var sfx = AudioGen.generate_beep(440.0, 0.1)
#        audio_player.stream = sfx
#        audio_player.play()

class_name AudioGen

static func generate_beep(freq: float = 440.0, duration: float = 0.1) -> AudioStreamWAV:
	var sample_rate := 22050
	var samples := int(sample_rate * duration)
	var data := PackedByteArray()
	data.resize(samples * 2)
	for i in range(samples):
		var t := float(i) / sample_rate
		var envelope := 1.0 - float(i) / samples
		var value := sin(2.0 * PI * freq * t) * 0.5 * envelope
		var sample_val := int(value * 32767)
		data[i * 2] = sample_val & 0xFF
		data[i * 2 + 1] = (sample_val >> 8) & 0xFF
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = sample_rate
	stream.data = data
	return stream

static func generate_explosion(duration: float = 0.3) -> AudioStreamWAV:
	var sample_rate := 22050
	var samples := int(sample_rate * duration)
	var data := PackedByteArray()
	data.resize(samples * 2)
	for i in range(samples):
		var envelope := 1.0 - float(i) / samples
		var value := (randf() * 2.0 - 1.0) * 0.5 * envelope
		var sample_val := int(value * 32767)
		data[i * 2] = sample_val & 0xFF
		data[i * 2 + 1] = (sample_val >> 8) & 0xFF
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = sample_rate
	stream.data = data
	return stream

static func generate_laser(duration: float = 0.15) -> AudioStreamWAV:
	var sample_rate := 22050
	var samples := int(sample_rate * duration)
	var data := PackedByteArray()
	data.resize(samples * 2)
	for i in range(samples):
		var t := float(i) / sample_rate
		var envelope := 1.0 - float(i) / samples
		var freq := 880.0 - (440.0 * float(i) / samples)
		var value := sin(2.0 * PI * freq * t) * 0.4 * envelope
		var sample_val := int(value * 32767)
		data[i * 2] = sample_val & 0xFF
		data[i * 2 + 1] = (sample_val >> 8) & 0xFF
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = sample_rate
	stream.data = data
	return stream

static func generate_pickup(duration: float = 0.15) -> AudioStreamWAV:
	var sample_rate := 22050
	var samples := int(sample_rate * duration)
	var data := PackedByteArray()
	data.resize(samples * 2)
	for i in range(samples):
		var t := float(i) / sample_rate
		var envelope := 1.0 - float(i) / samples
		var freq := 440.0 + (880.0 * float(i) / samples)
		var value := sin(2.0 * PI * freq * t) * 0.4 * envelope
		var sample_val := int(value * 32767)
		data[i * 2] = sample_val & 0xFF
		data[i * 2 + 1] = (sample_val >> 8) & 0xFF
	var stream := AudioStreamWAV.new()
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = sample_rate
	stream.data = data
	return stream
