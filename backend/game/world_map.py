"""Generate a reproducible spanning tree of rooms on the VTT grid."""

import random

from drf_spectacular.utils import OpenApiTypes, extend_schema
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from rest_framework.generics import GenericAPIView
from rest_framework.response import Response

from .api import find


class Layout(serializers.Serializer):
    name = serializers.CharField(max_length=90)
    seed = serializers.CharField(max_length=90)
    width = serializers.IntegerField(min_value=2, max_value=10)
    height = serializers.IntegerField(min_value=2, max_value=10)
    doors = serializers.IntegerField(min_value=0, max_value=100)
    density = serializers.IntegerField(min_value=0, max_value=100)
    room = serializers.IntegerField(min_value=2, max_value=6)


def maze(width, height, seed):
    rng = random.Random(seed)
    stack = [(0, 0)]
    visited = set(stack)
    exits = set()
    while stack:
        x, y = stack[-1]
        choices = [
            (a, b)
            for a, b in [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
            if 0 <= a < width and 0 <= b < height and (a, b) not in visited
        ]
        if not choices:
            stack.pop()
            continue
        new = rng.choice(choices)
        exits.add(frozenset(((x, y), new)))
        visited.add(new)
        stack.append(new)
    return exits


def generate(name, seed, width, height, doors, density, room):
    rng = random.Random(seed)
    exits = maze(width, height, seed)
    cell = 64
    size = cell * room
    walls = []
    lights = []
    regions = []

    def line(x, y, dx, dy, door=False):
        walls.append(
            dict(
                id=f"w{len(walls)}",
                x1=x,
                y1=y,
                x2=x + dx,
                y2=y + dy,
                type="door" if door else "solid",
                blocks_light=True,
                blocks_movement=True,
                blocks_vision=True,
                player_usable=door,
            )
        )

    line(0, 0, size * width, 0)
    line(0, 0, 0, size * height)
    for x in range(width):
        for y in range(height):
            a, b = x * size, y * size
            for target, px, py, dx, dy in [
                ((x + 1, y), a + size, b, 0, 1),
                ((x, y + 1), a, b + size, 1, 0),
            ]:
                if frozenset(((x, y), target)) not in exits:
                    line(px, py, dx * size, dy * size)
                elif rng.randrange(100) < doors:
                    span = (size - cell) / 2
                    line(px, py, dx * span, dy * span)
                    line(px + span * dx, py + span * dy, cell * dx, cell * dy, True)
                    line(
                        px + (span + cell) * dx,
                        py + (span + cell) * dy,
                        span * dx,
                        span * dy,
                    )
            if (x + y) % 3 == 0:
                lights.append(
                    dict(
                        id=f"L{x}-{y}",
                        name="Lanterna",
                        x=a + size / 2,
                        y=b + size / 2,
                        radius=room,
                        color="#ffba72",
                        visible=True,
                    )
                )
            if rng.randrange(100) < density:
                regions.append(
                    dict(
                        id=f"R{x}-{y}",
                        name="Escombros",
                        shape="rect",
                        terrain="difficult",
                        x=a,
                        y=b,
                        w=cell,
                        h=cell,
                        multiplier=2,
                        visible=True,
                        active=True,
                    )
                )
    return dict(
        name=name,
        grid_type="square",
        cell_size=cell,
        cols=width * room,
        rows=height * room,
        walls=walls,
        lights=lights,
        regions=regions,
        player_move=True,
        archived=False,
    )


class Preview(GenericAPIView):
    serializer_class = Layout

    @extend_schema(responses=OpenApiTypes.OBJECT)
    def post(self, request, table_id):
        table = find("GameTable", table_id)
        if table.owner_id != request.user.pk:
            raise PermissionDenied
        config = self.get_serializer(data=request.data)
        config.is_valid(raise_exception=True)
        return Response(generate(**config.validated_data))
