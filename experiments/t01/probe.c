/* SPDX-License-Identifier: GPL-2.0-or-later
 * CLASSIC T01A synthetic test adapter, not game content.
 */
#include <stdint.h>
#include <string.h>
#include "SDL.h"
#include "vga256d.h"
#include "video.h"
#include "mtrand.h"
#include "episodes.h"
#include "joystick.h"
#include "keyboard.h"
#include "platform_emscripten.h"

#define W 320
#define H 200
static uint8_t frame[W * H];

int t01_render(void)
{
    SDL_Surface *surface = SDL_CreateRGBSurface(0, W, H, 8, 0, 0, 0, 0);
    if (!surface || SDL_MUSTLOCK(surface) || surface->pitch < W) {
        if (surface) SDL_FreeSurface(surface);
        return 0;
    }
    JE_clr256(surface);
    JE_rectangle(surface, 10, 10, 30, 30, 7);
    fill_rectangle_xy(surface, 50, 40, 59, 49, 11);
    JE_pix(surface, 159, 99, 15);
    for (int y = 0; y < H; ++y)
        memcpy(frame + y * W, (uint8_t *)surface->pixels + y * surface->pitch, W);
    SDL_FreeSurface(surface);
    return 1;
}
uintptr_t t01_frame(void) { return (uintptr_t)frame; }
uint32_t t01_rng(void) { mt_srand(5489UL); return (uint32_t)mt_rand(); }

int t01_input(void)
{
    if (SDL_Init(SDL_INIT_EVENTS) != 0) return 0;
    ignore_joystick = true;
    vpad_set_key(SDL_SCANCODE_LEFT, 1);
    vpad_set_key(SDL_SCANCODE_SPACE, 1);
    handleSdlEvents();
    int held = keysactive[SDL_SCANCODE_LEFT] && keysactive[SDL_SCANCODE_SPACE];
    vpad_set_key(SDL_SCANCODE_LEFT, 0);
    vpad_set_key(SDL_SCANCODE_SPACE, 0);
    handleSdlEvents();
    int released = !keysactive[SDL_SCANCODE_LEFT] && !keysactive[SDL_SCANCODE_SPACE];
    keyboardClearInput();
    SDL_Quit();
    return held && released;
}

/* Existence check only, never ask the engine to parse a synthetic level. */
int t01_episode_mask(void)
{
    JE_scanForEpisodes();
    int mask = 0;
    for (int i = 0; i < EPISODE_MAX; ++i)
        if (episodeAvail[i]) mask |= 1 << i;
    return mask;
}
