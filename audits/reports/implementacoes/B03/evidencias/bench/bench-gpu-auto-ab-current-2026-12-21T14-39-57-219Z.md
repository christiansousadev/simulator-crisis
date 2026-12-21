# Benchmark — gpu, tier auto, 1600×1000, 2 runs (median), warm-up 25s, sample 8s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | script ms/s | style ms/s | layout ms/s | title ms | office ms | tier |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| staff-8 | 40.4 | 8.6 | 16.7 | 50.1 | 100 | 68.9 | 10583 | 18 | 12.5 | 16.4 | 3.1 | 168 | 135.8 | 39.7 | 1990 | 3427 | low |
| staff-max | 25.2 | 6.7 | 33.3 | 133.4 | 166.7 | 40.1 | 15274 | 50 | 2 | 2.5 | 4.2 | 144.8 | 192.6 | 29.4 | 3367 | 1906 | low |
