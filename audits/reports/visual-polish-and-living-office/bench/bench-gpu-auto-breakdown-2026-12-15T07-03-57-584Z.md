# Benchmark — gpu, tier auto, 1600×1000, 2 runs (median), warm-up 10s, sample 8s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | anim ms | script ms/s | style ms/s | layout ms/s | title ms | office ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staff-8 | 25.3 | 10 | 33.4 | 83.4 | 100 | 92.9 | 10899 | 21 | 25 | 7.9 | 213.4 | 144.3 | 33.7 | 3850 | 3302 |
| staff-8-frozen-characters | 54.6 | 15 | 16.7 | 33.4 | 50.1 | 40.1 | 10848 | 21 | 20.7 | 7.9 | 47.3 | 72.2 | 30.1 | 815 | 1440 |
| staff-8-static-scene | 54.8 | 15 | 16.7 | 33.4 | 66.6 | 29.8 | 10846 | 21 | 21.8 | 7.7 | 46.8 | 79.8 | 26.3 | 769 | 1329 |
