# Benchmark — gpu, tier low, 1600×1000, 3 runs (median), warm-up 8s, sample 8s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | deferred frames | script ms/s | style ms/s | layout ms/s | title ms | office ms | tier |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staff-8 | 25.4 | 6.7 | 33.3 | 83.4 | 116.7 | 48.1 | 10436 | 18 | 6.6 | 1.8 | 4.6 | 204 | 169.3 | 177.7 | 35 | 1050 | 1602 | low |
| staff-max | 22.5 | 6.7 | 33.4 | 100 | 133.3 | 61 | 14947 | 50 | 2.2 | 1 | 4.5 | 180 | 155.9 | 171 | 30.4 | 1040 | 2220 | low |
| support-desk-5x | 32.6 | 7.5 | 33.3 | 66.7 | 100 | 48.1 | 9851 | 14 | 12.2 | 16.3 | 3.5 | 236 | 157 | 144.3 | 25.6 | 1088 | 1467 | low |
