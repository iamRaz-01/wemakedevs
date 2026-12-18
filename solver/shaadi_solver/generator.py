from __future__ import annotations

import random

from .models import Guest, SolveRequest, SolverConstraints, Table


_MALE_FIRST_NAMES = (
    "Aarav", "Aditya", "Akash", "Amit", "Arjun", "Ashish", "Deepak", "Dev",
    "Gaurav", "Harish", "Kabir", "Karan", "Manish", "Mohit", "Naveen", "Nikhil",
    "Pankaj", "Pranav", "Rahul", "Rajesh", "Rohan", "Sandeep", "Sanjay", "Siddharth",
    "Sumit", "Tarun", "Tushar", "Varun", "Vikram", "Vivaan",
)

_FEMALE_FIRST_NAMES = (
    "Aisha", "Anita", "Ananya", "Bhavna", "Diya", "Divya", "Geeta", "Ishita",
    "Kavita", "Kavya", "Kriti", "Meena", "Meera", "Nandini", "Neha", "Nisha",
    "Pallavi", "Pooja", "Priya", "Radha", "Rekha", "Riya", "Seema", "Shreya",
    "Shruti", "Sneha", "Sonal", "Sunita", "Swati", "Tanvi",
)

_SURNAMES = (
    "Sharma", "Verma", "Kapoor", "Malhotra", "Khanna", "Mehta", "Patel", "Gupta",
    "Bhatia", "Sethi", "Chopra", "Bansal", "Agarwal", "Joshi", "Nair", "Iyer",
    "Rao", "Kulkarni", "Desai", "Sinha", "Arora", "Tandon", "Saxena", "Chaudhary",
)


def _pick_family_size(rng: random.Random, remaining: int) -> int:
    """Pick a family size in [3, 8] such that any leftover stays >= 3 or 0."""
    if remaining <= 8:
        return remaining
    valid_sizes = [s for s in range(3, 9) if remaining - s >= 3]
    return rng.choice(valid_sizes)


def generate_wedding_dataset(
    seed: int = 42,
    num_guests: int = 400,
    target_elderly: int = 25,
    target_wheelchairs: int = 6,
) -> SolveRequest:
    """Generate a deterministic, realistic Indian winter wedding dataset."""
    if num_guests < 24:
        raise ValueError("num_guests must be at least 24 to hold anchor families.")

    rng = random.Random(seed)
    guests: list[Guest] = []
    family_ids: list[str] = []

    def make_id(n: int) -> str:
        return f"G{n:03d}"

    # Anchor family 1 (5): Groom's grandparents + parents + sibling
    fam1 = "FAM-001"
    family_ids.append(fam1)
    guests.extend([
        Guest(id=make_id(1), name="Dadi Kamala Sharma", family_id=fam1, age=76, needs_wheelchair=True, cold_sensitive=True),
        Guest(id=make_id(2), name="Dada Harish Sharma", family_id=fam1, age=79, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(3), name="Rajesh Sharma", family_id=fam1, age=52, needs_wheelchair=False, cold_sensitive=False),
        Guest(id=make_id(4), name="Sunita Sharma", family_id=fam1, age=49, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(5), name="Karan Sharma", family_id=fam1, age=24, needs_wheelchair=False, cold_sensitive=False),
    ])

    # Anchor family 2 (5): Bride's grandparents + parents + sibling
    fam2 = "FAM-002"
    family_ids.append(fam2)
    guests.extend([
        Guest(id=make_id(6), name="Nani Shanta Mehta", family_id=fam2, age=74, needs_wheelchair=True, cold_sensitive=True),
        Guest(id=make_id(7), name="Nana Mohan Mehta", family_id=fam2, age=78, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(8), name="Vikram Mehta", family_id=fam2, age=54, needs_wheelchair=False, cold_sensitive=False),
        Guest(id=make_id(9), name="Anjali Mehta", family_id=fam2, age=50, needs_wheelchair=False, cold_sensitive=False),
        Guest(id=make_id(10), name="Diya Mehta", family_id=fam2, age=22, needs_wheelchair=False, cold_sensitive=False),
    ])

    # Anchor family 3 (4): Feuding Uncle #1 (Chacha Ramesh Verma)
    fam3 = "FAM-003"
    family_ids.append(fam3)
    guests.extend([
        Guest(id=make_id(11), name="Chacha Ramesh Verma", family_id=fam3, age=66, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(12), name="Chachi Rekha Verma", family_id=fam3, age=62, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(13), name="Aditya Verma", family_id=fam3, age=34, needs_wheelchair=False, cold_sensitive=False),
        Guest(id=make_id(14), name="Neha Verma", family_id=fam3, age=31, needs_wheelchair=False, cold_sensitive=False),
    ])

    # Anchor family 4 (4): Feuding Uncle #2 (Mama Suresh Kapoor)
    fam4 = "FAM-004"
    family_ids.append(fam4)
    guests.extend([
        Guest(id=make_id(15), name="Mama Suresh Kapoor", family_id=fam4, age=67, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(16), name="Mami Seema Kapoor", family_id=fam4, age=63, needs_wheelchair=False, cold_sensitive=True),
        Guest(id=make_id(17), name="Siddharth Kapoor", family_id=fam4, age=36, needs_wheelchair=False, cold_sensitive=False),
        Guest(id=make_id(18), name="Pooja Kapoor", family_id=fam4, age=33, needs_wheelchair=False, cold_sensitive=False),
    ])

    # Partition remaining guests into families of size 3-8
    remaining = num_guests - len(guests)
    fam_num = 5
    gid = len(guests) + 1
    generated_families: list[list[Guest]] = []

    while remaining > 0:
        size = _pick_family_size(rng, remaining)
        fid = f"FAM-{fam_num:03d}"
        fam_num += 1
        family_ids.append(fid)
        surname = rng.choice(_SURNAMES)
        members: list[Guest] = []

        for idx in range(size):
            if idx % 2 == 0:
                first = rng.choice(_MALE_FIRST_NAMES)
            else:
                first = rng.choice(_FEMALE_FIRST_NAMES)
            if idx == 0:
                age = rng.randint(42, 60)
            elif idx == 1:
                age = rng.randint(39, 58)
            elif idx == size - 1 and size >= 4:
                age = rng.randint(5, 18)
            else:
                age = rng.randint(19, 44)

            cold = age <= 10 or rng.random() < 0.12
            members.append(
                Guest(
                    id=make_id(gid),
                    name=f"{first} {surname}",
                    family_id=fid,
                    age=age,
                    needs_wheelchair=False,
                    cold_sensitive=cold,
                )
            )
            gid += 1

        guests.extend(members)
        generated_families.append(members)
        remaining -= size

    # Assign remaining wheelchair users (max 1 per generated family so seat-units <= 9)
    wc_needed = max(0, target_wheelchairs - sum(1 for g in guests if g.needs_wheelchair))
    wc_candidates = list(generated_families)
    rng.shuffle(wc_candidates)
    for fam_members in wc_candidates[:wc_needed]:
        member = fam_members[0]
        member.needs_wheelchair = True
        member.age = rng.randint(66, 84)
        member.cold_sensitive = True

    # Assign remaining elderly guests (age >= 65) up to target_elderly
    current_elderly = sum(1 for g in guests if g.age >= 65)
    elderly_needed = max(0, target_elderly - current_elderly)
    non_elderly_pool = [g for g in guests[18:] if g.age < 65 and not g.needs_wheelchair]
    rng.shuffle(non_elderly_pool)
    for g in non_elderly_pool[:elderly_needed]:
        g.age = rng.randint(65, 85)
        g.cold_sensitive = True

    # Build 46 tables of capacity 10 (460 seat-units for ~406 required units)
    tables: list[Table] = []
    warm_accessible = {1, 2, 4, 6, 9, 12}
    neutral_accessible = {16, 19, 23, 27, 31, 35}

    for idx in range(1, 47):
        tid = f"T{idx:02d}"
        if idx <= 14:
            zone = "warm"
            accessible = idx in warm_accessible
        elif idx <= 36:
            zone = "neutral"
            accessible = idx in neutral_accessible
        else:
            zone = "draughty"
            accessible = False
        tables.append(
            Table(
                id=tid,
                capacity=10,
                zone=zone,
                wheelchair_accessible=accessible,
                max_wheelchairs=2 if accessible else 0,
            )
        )

    constraints = SolverConstraints(
        separate_pairs=[("G011", "G015")],
        keep_together=family_ids,
    )

    return SolveRequest(
        guests=guests,
        tables=tables,
        constraints=constraints,
    )
