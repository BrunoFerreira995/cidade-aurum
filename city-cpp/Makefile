# CIDADE AURUM — renderer C++ (Apple clang, arm64). Flags de otimização: -O3 + fast-math + CPU nativa + LTO.
CXX      ?= clang++
CXXFLAGS ?= -O3 -ffast-math -mcpu=native -flto -std=c++17 -Wall -Wextra -Wno-unused-parameter -Wno-unused-function
LDFLAGS  ?= -pthread -flto

all: city_bench

city_bench: src/main.cpp
	$(CXX) $(CXXFLAGS) $< -o $@ $(LDFLAGS)

bench: city_bench
	mkdir -p out && ./city_bench --w 270 --h 480 --frames 1000000 | tee out/bench-270x480-1M.json

bench-hd: city_bench
	mkdir -p out && ./city_bench --w 1080 --h 1920 --frames 300 | tee out/bench-1080x1920-300.json

clean:
	rm -f city_bench
.PHONY: all bench bench-hd clean
