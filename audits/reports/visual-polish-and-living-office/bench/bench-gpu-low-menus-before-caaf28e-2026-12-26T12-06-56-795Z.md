# Benchmark — gpu, tier low, 1600×1000, 3 runs (median), warm-up 4s, sample 5s

Renderer: `ANGLE (Intel, Intel(R) UHD Graphics (0x00009A68) Direct3D11 vs_5_0 ps_5_0, D3D11)`

| scenario | FPS avg | FPS min | median ms | p95 ms | p99 ms | heap MB | SVG nodes | people on screen | char Hz | walker Hz | anim ms | deferred frames | script ms/s | style ms/s | layout ms/s | title ms | office ms | catalog ms | tier |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| title | 60 | 30 | 16.7 | 16.8 | 16.8 | 24.8 | 10515 | 16 | 6.2 | 27.4 | 1.3 | 65 | 123.4 | 97.8 | 16.1 | 556 | – | – | low |
| catalog | 60.1 | 59.5 | 16.7 | 16.7 | 16.8 | 23.4 | 11913 | 4 | 3.6 | – | 0.6 | 0 | 44.1 | 28.5 | 5.4 | 716 | – | 1361 | low |
