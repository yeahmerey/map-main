"""Сортировка с тем же порядком, что List.sort в прежнем приложении (Dart).

Сортировка Dart нестабильна: элементы с равным ключом (например, результаты поиска с одинаковой
оценкой) она расставляет по-своему. Чтобы список результатов выглядел точно как раньше,
здесь повторён её алгоритм: вставками до 32 элементов, иначе быстрая сортировка с двумя опорными.
"""

from collections.abc import Callable
from typing import TypeVar

T = TypeVar("T")

_INSERTION_SORT_THRESHOLD = 32


def dart_sort(a: list[T], compare: Callable[[T, T], int]) -> None:
    _do_sort(a, 0, len(a) - 1, compare)


def _do_sort(a, left, right, compare):
    if right - left <= _INSERTION_SORT_THRESHOLD:
        _insertion_sort(a, left, right, compare)
    else:
        _dual_pivot_quicksort(a, left, right, compare)


def _insertion_sort(a, left, right, compare):
    for i in range(left + 1, right + 1):
        el = a[i]
        j = i
        while j > left and compare(a[j - 1], el) > 0:
            a[j] = a[j - 1]
            j -= 1
        a[j] = el


def _dual_pivot_quicksort(a, left, right, compare):
    sixth = (right - left + 1) // 6
    index1 = left + sixth
    index5 = right - sixth
    index3 = (left + right) // 2
    index2 = index3 - sixth
    index4 = index3 + sixth

    el1, el2, el3, el4, el5 = a[index1], a[index2], a[index3], a[index4], a[index5]
    # сеть сортировки для пяти элементов
    if compare(el1, el2) > 0:
        el1, el2 = el2, el1
    if compare(el4, el5) > 0:
        el4, el5 = el5, el4
    if compare(el1, el3) > 0:
        el1, el3 = el3, el1
    if compare(el2, el3) > 0:
        el2, el3 = el3, el2
    if compare(el1, el4) > 0:
        el1, el4 = el4, el1
    if compare(el3, el4) > 0:
        el3, el4 = el4, el3
    if compare(el2, el5) > 0:
        el2, el5 = el5, el2
    if compare(el2, el3) > 0:
        el2, el3 = el3, el2
    if compare(el4, el5) > 0:
        el4, el5 = el5, el4

    pivot1, pivot2 = el2, el4
    a[index1] = el1
    a[index3] = el3
    a[index5] = el5
    a[index2] = a[left]
    a[index4] = a[right]

    less = left + 1
    great = right - 1
    pivots_are_equal = compare(pivot1, pivot2) == 0
    if pivots_are_equal:
        pivot = pivot1
        k = less
        while k <= great:
            ak = a[k]
            comp = compare(ak, pivot)
            if comp == 0:
                k += 1
                continue
            if comp < 0:
                if k != less:
                    a[k] = a[less]
                    a[less] = ak
                less += 1
            else:
                while True:
                    comp = compare(a[great], pivot)
                    if comp > 0:
                        great -= 1
                        continue
                    elif comp < 0:
                        a[k] = a[less]
                        a[less] = a[great]
                        less += 1
                        a[great] = ak
                        great -= 1
                        break
                    else:
                        a[k] = a[great]
                        a[great] = ak
                        great -= 1
                        break
            k += 1
    else:
        k = less
        while k <= great:
            ak = a[k]
            if compare(ak, pivot1) < 0:
                if k != less:
                    a[k] = a[less]
                    a[less] = ak
                less += 1
            elif compare(ak, pivot2) > 0:
                while True:
                    comp = compare(a[great], pivot2)
                    if comp > 0:
                        great -= 1
                        if great < k:
                            break
                        continue
                    else:
                        if compare(a[great], pivot1) < 0:
                            a[k] = a[less]
                            a[less] = a[great]
                            less += 1
                            a[great] = ak
                            great -= 1
                        else:
                            a[k] = a[great]
                            a[great] = ak
                            great -= 1
                        break
            k += 1

    a[left] = a[less - 1]
    a[less - 1] = pivot1
    a[right] = a[great + 1]
    a[great + 1] = pivot2

    _do_sort(a, left, less - 2, compare)
    _do_sort(a, great + 2, right, compare)

    if pivots_are_equal:
        return

    if less < index1 and great > index5:
        while compare(a[less], pivot1) == 0:
            less += 1
        while compare(a[great], pivot2) == 0:
            great -= 1
        k = less
        while k <= great:
            ak = a[k]
            if compare(ak, pivot1) == 0:
                if k != less:
                    a[k] = a[less]
                    a[less] = ak
                less += 1
            elif compare(ak, pivot2) == 0:
                while True:
                    comp = compare(a[great], pivot2)
                    if comp == 0:
                        great -= 1
                        if great < k:
                            break
                        continue
                    else:
                        if compare(a[great], pivot1) < 0:
                            a[k] = a[less]
                            a[less] = a[great]
                            less += 1
                            a[great] = ak
                            great -= 1
                        else:
                            a[k] = a[great]
                            a[great] = ak
                            great -= 1
                        break
            k += 1
        _do_sort(a, less, great, compare)
    else:
        _do_sort(a, less, great, compare)
