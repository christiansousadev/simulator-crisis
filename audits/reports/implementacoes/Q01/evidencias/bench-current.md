# Benchmark — gpu, tier low, 1600×1000, 5 runs (median), warm-up 8s, sample 8s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | deferred frames | script ms/s | style ms/s | layout ms/s | title ms | office ms | tier |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staff-8 | 47.4 | 12 | 16.7 | 49.9 | 66.7 | 37.8 | 10426 | 18 | 12.6 | 8.2 | 2.8 | 379 | 177.6 | 138.1 | 40.1 | 896 | 1301 | low |
| staff-max | 37.7 | 10 | 16.7 | 50.1 | 83.4 | 54.2 | 14977 | 50 | 3.6 | 2.5 | 2.9 | 302 | 158.7 | 151.6 | 34.3 | 873 | 1548 | low |
| support-desk-5x | 57 | 15 | 16.7 | 33.2 | 33.4 | 31.6 | 9710 | 13 | 15.2 | 24.5 | 1.4 | 68 | 114.6 | 93 | 24.7 | 816 | 1203 | low |
