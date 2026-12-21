# Benchmark — gpu, tier auto, 1600×1000, 3 runs (median), warm-up 25s, sample 8s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | script ms/s | style ms/s | layout ms/s | title ms | office ms | tier |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staff-8 | 27.3 | 6.7 | 33.3 | 83.4 | 116.7 | 31.6 | 10595 | 18 | 9.3 | 11.4 | 3.3 | 147.4 | 135.4 | 35 | 2031 | 1941 | low |
| staff-max | 13.5 | 5 | 66.6 | 183.4 | 199.9 | 57.5 | 15161 | 50 | 1.7 | 0.9 | 3.9 | 136.7 | 222.4 | 27 | 1137 | 1900 | low |
| support-desk | 51.3 | 15 | 16.7 | 33.4 | 50 | 35.6 | 9705 | 13 | 13.2 | 11 | 2.2 | 111.8 | 73.5 | 13.7 | 2651 | 9743 | low |
| support-desk-5x | 57.1 | 15 | 16.7 | 16.8 | 33.4 | 40.1 | 9723 | 13 | 12.4 | 20 | 1.8 | 105.1 | 92.9 | 20.9 | 966 | 1429 | low |
