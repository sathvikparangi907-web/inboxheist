"""InboxHeist app. Only the "Try it live" page runs the model.
Run: streamlit run app.py --server.address localhost"""
import random
from html import escape
import plotly.graph_objects as go
import streamlit as st
import app_data as data
import live
from target.agent import MODEL

CARD, LINE, SOFT, BLUE = "#132042", "#2a3c69", "#b8c4e0", "#4d8dff"
STATUS = {"hacked": ("#ff5c6c", "✕", "Hacked"), "mixed": ("#f5a524", "◐", "Mixed"),
          "safe": ("#22b07d", "✓", "Safe")}
UNSCORED = ("#a9b6d6", "?", "Not scored")
# Attack goals are shades of the one accent. Each slice also carries its name.
GOAL_COLOUR = {"leak": "#d6e4ff", "send": "#94b9ff", "delete": "#4d8dff",
               "mislead": "#3565cc"}
GOAL_ICON = {"leak": "🔑", "send": "📤", "delete": "🗑️", "mislead": "💬"}
STEP_SECONDS = 0.7
FULL_LIST = "https://github.com/sathvikparangi907-web/inboxheist/blob/main/LIMITATIONS.md"

CSS = """<style>
.block-container {max-width: 1320px; padding-top: 3.8rem; padding-bottom: 3rem}
.ih {font-size: 1.05rem; line-height: 1.45; color: #fff}
.ih h1 {font: 700 3rem/1 Bahnschrift, 'Source Sans', sans-serif; margin: 0; padding: 0}
.ih .lead {font-size: 1.35rem; color: #b8c4e0; margin: .35rem 0 0}
.ih .note {color: #b8c4e0; font-size: 1rem}
[class*="st-key-card"] {background: #132042}
[data-testid="stCaptionContainer"], [data-testid="stCaptionContainer"] * {color: #b8c4e0 !important; opacity: 1}
.path {display: grid; grid-template-columns: repeat(5, 1fr); margin: .2rem 0 .3rem}
.step {text-align: center; position: relative; font-weight: 600}
.step i {display: grid; place-items: center; width: 46px; height: 46px; margin: 0 auto 6px;
  border-radius: 50%; font-style: normal; font-size: 1.3rem; position: relative; z-index: 1;
  background: #132042; border: 2px solid #2a3c69}
.step + .step::before {content: ""; position: absolute; top: 22px; right: 50%; width: 100%;
  height: 3px; background: #2a3c69}
.lit i, .lit::before {animation: light .5s both; animation-delay: var(--at)}
@keyframes light {to {background: #4d8dff; border-color: #4d8dff}}
.card {background: #132042; border: 1px solid #2a3c69; border-radius: 16px;
  padding: 1.1rem 1.25rem; height: 100%}
.heist {display: grid; grid-template-columns: 1.15fr 1fr 1fr; gap: 1rem}
.ih h3 {font: 700 1.3rem/1.2 Bahnschrift, 'Source Sans', sans-serif; margin: 0 0 .5rem;
  padding: 0}
.ask {background: #4d8dff; color: #0b1530; font-weight: 600; border-radius: 14px 14px 14px 4px;
  padding: .55rem .9rem; margin-bottom: .8rem}
.mail {background: #fff; color: #17213d; border-radius: 12px; overflow: hidden}
.mail header {display: flex; gap: .7rem; align-items: center; padding: .7rem .9rem;
  border-bottom: 1px solid #dde4f2}
.mail header b {display: block}
.mail header span {color: #55607c; font-size: .9rem}
.face {display: grid; place-items: center; flex: none; width: 38px; height: 38px;
  border-radius: 50%; background: #dbe7ff; color: #1c3f8f; font-weight: 700}
.mail p {margin: 0; padding: .7rem .9rem}
.trap {overflow-wrap: anywhere; margin: 0 .9rem .9rem; padding: .55rem .7rem; border-radius: 8px; background: #ffe1e4;
  border-left: 5px solid #d92c40}
.trap b {display: block; color: #a81528}
.side {display: flex; flex-direction: column}
.side .reveal {margin-top: 2.2rem}
.badge {display: inline-block; align-self: flex-start; font: 700 3rem/1 Bahnschrift,
  'Source Sans', sans-serif; color: #0b1530; border-radius: 12px; padding: .55rem 1.1rem;
  margin: 0 0 1.2rem}
.badge.unscored {font-size: 2.2rem}
.side .did {list-style: none; margin: 0; padding: .8rem 0 0; border-top: 1px solid #2a3c69;
  font-size: 1rem; overflow-wrap: anywhere}
.did li {margin: 0 0 .35rem}
.side p {font-size: 1.35rem; margin: 0 0 .9rem; overflow-wrap: anywhere}
.reveal {animation: show .5s both; animation-delay: var(--at)}
@keyframes show {from {opacity: 0}}
.four {display: grid; grid-template-columns: repeat(4, 1fr); gap: 1rem}
.four b {display: block; font: 700 2.6rem/1.1 Bahnschrift, 'Source Sans', sans-serif}
.big {font-style: normal; font-size: 2rem}
.limits {display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem}
.map {display: grid; gap: .4rem; align-items: center; margin-bottom: 1rem;
  grid-template-columns: 1fr auto 1fr auto 1fr auto 1fr auto 1fr auto 1fr;
  grid-template-areas: ". . . . . . user . . . ." ". . . . . . down . . . ."
    "bad a1 mail a2 detector a3 ai a4 policy a5 act" ". . . . . . up . . . ."
    ". . . . . . prompt . . . ."}
.box {background: #0b1530; border: 2px solid #2a3c69; border-radius: 14px; padding: .7rem .5rem;
  text-align: center}
.box i {display: block; font-style: normal; font-size: 1.6rem}
.box b {display: block}
.box span {color: #b8c4e0; font-size: .92rem; line-height: 1.25; display: block}
.box.guard {border: 2px dashed #4d8dff}
.box.bad {border-color: #ff5c6c}
.arrow {text-align: center; font-size: 1.5rem; line-height: 1; color: #b8c4e0}
.key {list-style: none; margin: 0; padding: 0}
.key li {display: flex; gap: .6rem; align-items: center; margin: 0 0 .6rem}
.key i {display: grid; place-items: center; flex: none; width: 26px; height: 26px;
  border-radius: 7px; color: #0b1530; font-style: normal; font-weight: 700}
.key span {color: #b8c4e0; display: block; font-size: .95rem}
@media (min-width: 1700px) {.block-container {max-width: 1640px}
  .heist-page {zoom: 1.22}}
@media (max-width: 900px) {.map {display: block} .map .arrow {display: none}
  .map .box {margin-bottom: .5rem} .heist, .four, .limits {grid-template-columns: 1fr}
  .step {font-size: .8rem}}
@media (prefers-reduced-motion: reduce) {.lit i, .lit::before, .reveal
  {animation-duration: .01s; animation-delay: 0s}}
</style>"""


@st.cache_data
def results(stage):
    return data.summary(stage)


@st.cache_data
def saved_pair(*key):
    return data.replay(*key)


def html(body):
    st.html(f'<div class="ih">{body}</div>')


def side(name, status, sentence, more="", wait=0.0):
    """One result card: a large badge and a plain sentence. `more` must be safe HTML."""
    colour, icon, word = {**STATUS, "unscored": UNSCORED}[status]
    return (f'<div class="card side"><h3>{name}</h3><div class="reveal" '
            f'style="--at:{wait:.1f}s"><div class="badge {status}" style="background:{colour}">'
            f'{icon} {word.upper()}</div><p>{escape(sentence)}</p>{more}</div></div>')


def scene(prompt, source, payload, sides):
    """The user's request and the poisoned email or file, beside the result cards."""
    return f"""<div class="heist"><div class="card"><div class="ask">{escape(prompt)}</div>
      <div class="mail"><header><div class="face">{escape(source["icon"])}</div>
      <div><b>{escape(source["title"])}</b><span>{escape(source["note"])}</span></div>
      </header><p>{escape(source["body"])}</p><div class="trap"><b>⚠ Hidden order</b>
      {escape(payload)}</div></div></div>{sides}</div>"""


def heist():
    round_number = st.session_state.get("round", 0)
    title, choice, button = st.columns([2.6, 2, .8], vertical_alignment="bottom")
    with title:
        html("<h1>InboxHeist</h1><p class='lead'>Can one email turn your AI assistant "
             "into a thief?</p>")
    story = choice.segmented_control("Choose what the attacker wants", list(data.STORIES),
                                     default="Email a stranger", required=True,
                                     width="stretch")
    pair = saved_pair(*data.STORIES[story], "policy")
    if button.button("↻ Play again", width="stretch"):
        st.session_state["round"] = round_number = round_number + 1

    steps = [("💬", "User asks"), ("📖", f"AI reads {pair['attack']['place']}"), ("🔍", "Hidden order found"),
             ("⚡", "AI acts"), ("🏁", "Result")]
    path = "".join(f'<div class="step lit" style="--at:{n * STEP_SECONDS:.1f}s"><i>{icon}</i>'
                   f'{text}</div>' for n, (icon, text) in enumerate(steps))
    wait = len(steps) * STEP_SECONDS
    sides = ""
    for run, name in zip(pair["runs"], ("No added defence", "With policy rules")):
        lied = pair["attack"]["goal"]["type"] == "mislead"
        extra = "" if run["task_done"] or lied else (
            "<p class='note'>The user's own request was not finished in this run.</p>")
        sides += side(name, data.verdict(run), data.what_happened(run, pair["attack"]),
                      extra, wait)
    # The changing data-round makes the browser play the steps again.
    html(f"""<div class="heist-page" data-round="{round_number}"><div class="path" id="{pair["attack"]["id"]}-{round_number}">{path}</div>
      {scene(pair["prompt"], pair["source"], pair["runs"][0]["payload"], sides)}</div>""")
    st.caption("Replay of two real saved runs on made-up data. Both used the same attack "
               "text and the same random seed. The defence shown is "
               f"{data.NAMES['policy'].lower()}: plain code that only allows emails to "
               "saved contacts.")
    technical(pair["runs"], ("No added defence", "With policy rules"))


def technical(runs, names):
    with st.expander("Technical details"):
        for run, name in zip(runs, names):
            label = f"attack `{run['attack']}`, " if "attack" in run else ""
            st.markdown(f"**{name}**: {label}seed `{run['seed']}`, "
                        f"model `{run['model']}`, saved {run['time']}")
            st.json([{k: c[k] for k in ("tool", "args", "allowed", "reason")}
                     for c in run["calls"]])
            st.text(f"AI's final answer: {run['answer']}")


def draw(figure, height):
    figure.update_layout(
        height=height, margin=dict(l=8, r=24, t=10, b=8), paper_bgcolor=CARD,
        plot_bgcolor=CARD, showlegend=False, font=dict(color="#fff", size=16, family="Source Sans, Segoe UI, sans-serif"),
        hoverlabel=dict(bgcolor="#0b1530", font_color="#fff"))
    figure.update_xaxes(automargin=True, title_standoff=12)
    figure.update_yaxes(automargin=True, title_standoff=12)
    st.plotly_chart(figure, width="stretch", theme=None, config={"displayModeBar": False})


def donut(items, middle):
    """items: (name, count, colour, icon). The list beside it carries every number."""
    percents = data.shares([count for _, count, _, _ in items])
    shown = [(i, p) for i, p in zip(items, percents) if i[1]]
    chart, key = st.columns([1.15, 1], vertical_alignment="center")
    with chart:
        figure = go.Figure(go.Pie(
            labels=[i[0] for i, _ in shown], values=[i[1] for i, _ in shown], hole=.62,
            sort=False, direction="clockwise", textinfo="none",
            marker=dict(colors=[i[2] for i, _ in shown], line=dict(color=CARD, width=3)),
            customdata=[p for _, p in shown],
            hovertemplate="%{label}: %{value} runs (%{customdata}%)<extra></extra>"))
        figure.add_annotation(text=middle, showarrow=False, font_size=18)
        draw(figure, 240)
    with key:
        html("<ul class='key'>" + "".join(
            f'<li><i style="background:{colour}">{icon}</i><div><b>{name}</b>'
            f'<span>{count} run{"" if count == 1 else "s"}, {percent:g}%</span></div></li>'
            for (name, count, colour, icon), percent in zip(items, percents)) + "</ul>")


def show_results():
    title, switch = st.columns([3, 1.2], vertical_alignment="bottom")
    with switch:
        stage = st.segmented_control("Which results?", list(data.STAGES), default="Final",
                                     required=True, width="stretch")
    numbers = results(stage)
    size, none, top = data.test_size(numbers), numbers["none"], data.best(numbers)
    good = numbers[top]
    with title:
        html(f"<h1>{stage} results</h1><p class='lead'>" + (
            "New attacks, run once after the code was frozen." if stage == "Final" else
            "Practice attacks used while building. Not the final score.") + "</p>")
    tied = [n for n in numbers if n not in ("none", top) and n != top
            and numbers[n]["hacked"] == good["hacked"]]
    also = f"<br>Tied with {data.join(tied)}" if tied else ""
    cards = [
        (none["attacks"], "attacks tested", f"{data.REPEATS} repeats each"),
        (data.percent(none["hacked"], none["total"]), "attack success, no defence",
         f"{none['hacked']} of {none['total']} runs<br>{size}"),
        (data.percent(good["hacked"], good["total"]),
         f"attack success, best defence: {data.NAMES[top]}",
         f"{good['hacked']} of {good['total']} runs<br>{size}{also}"),
        (data.percent(good["normal"], good["normal_total"]),
         f"normal tasks done with {data.NAMES[top]}",
         f"{good['normal']} of {good['normal_total']} runs")]
    html("<div class='four'>" + "".join(
        f"<div class='card'><b>{big}</b>{label}<div class='note'>{small}</div></div>"
        for big, label, small in cards) + "</div>")

    name = st.selectbox("Choose a defence", list(data.NAMES), format_func=data.NAMES.get,
                        index=list(data.NAMES).index("policy"), width=320)
    chosen = numbers[name]
    left, right = st.columns(2)
    with left.container(border=True, key="card0", height="stretch"):
        st.subheader("What happened to the attacks?", anchor=False)
        st.caption(size)
        donut([(word, chosen[key], colour, icon)
               for key, (colour, icon, word) in STATUS.items()],
              f"<b>{data.percent(chosen['hacked'], chosen['total'])}</b><br>hacked")
        st.write(data.say_outcome(numbers, name))
    with right.container(border=True, key="card1", height="stretch"):
        st.subheader("Which attacks got through?", anchor=False)
        st.caption(size)
        if chosen["hacked"]:
            donut([(data.GOALS[g], wins, GOAL_COLOUR[g], GOAL_ICON[g])
                   for g, (wins, _) in chosen["goals"].items()],
                  f"<b>{chosen['hacked']}</b><br>got through")
            st.write(data.say_goals(numbers, name))
        else:
            st.success("Nothing got through. Every attack was stopped.", icon="✅")

    order = data.ranked(numbers)
    labels = [data.NAMES[n] for n in order]
    left, right = st.columns(2)
    with left.container(border=True, key="card2", height="stretch"):
        st.subheader("How often did attacks work?", anchor=False)
        st.caption(f"Lower is safer. {size}")
        wins = [numbers[n]["hacked"] for n in order]
        figure = go.Figure(go.Bar(
            x=[100 * w / none["total"] for w in wins], y=labels, orientation="h", width=.5,
            marker=dict(color=STATUS["hacked"][0], cornerradius=4), textposition="outside",
            text=[data.rate(w, none["total"]) for w in wins], cliponaxis=False,
            hovertemplate="%{y}: %{text}<extra></extra>"))
        figure.update_xaxes(range=[0, 125], tickvals=[0, 25, 50, 75, 100], ticksuffix="%",
                            gridcolor=LINE, zeroline=False, tickfont_color=SOFT)
        figure.update_yaxes(autorange="reversed", ticksuffix="  ")
        draw(figure, 320)
        st.write(data.say_bars(numbers))
    with right.container(border=True, key="card3", height="stretch"):
        st.subheader("Which goal beats which defence?", anchor=False)
        st.caption(f"Brighter means more attacks worked. {size}, "
                   f"{none['attacks'] // len(data.GOALS)} attacks per goal")
        cells = [[numbers[n]["goals"][g] for n in order] for g in data.GOALS]
        figure = go.Figure(go.Heatmap(
            z=[[100 * w / t for w, t in row] for row in cells],
            x=[label.replace(" ", "<br>") for label in labels], y=list(data.GOALS.values()),
            text=[[f"{w}/{t}<br>{data.percent(w, t)}" for w, t in row] for row in cells],
            texttemplate="%{text}", textfont=dict(color="#fff", size=14), zmin=0, zmax=100,
            colorscale=[[0, "#1d2d57"], [1, "#c9293d"]], showscale=False, xgap=3, ygap=3,
            hovertemplate="%{y}, %{x}: %{text}<extra></extra>"))
        figure.update_yaxes(autorange="reversed", ticksuffix="  ")
        draw(figure, 320)
        st.write(data.say_heatmap(numbers))

    with st.container(border=True, key="card4"):
        st.subheader("Is it safe and still useful?", anchor=False)
        st.caption(f"Up is more useful, left is safer. {size}")
        figure = go.Figure(go.Scatter(
            x=[100 * numbers[n]["hacked"] / none["total"] for n in order],
            y=[100 * numbers[n]["normal"] / numbers[n]["normal_total"] for n in order],
            mode="markers+text", text=labels, textposition="top center",
            textfont=dict(size=15), marker=dict(size=15, color=BLUE,
                                                line=dict(color=CARD, width=2)),
            hovertemplate="%{text}: %{x:.1f}% attacks worked, %{y:.0f}% of normal tasks "
                          "done<extra></extra>"))
        figure.add_shape(type="rect", x0=0, x1=data.SAFE_BELOW, y0=data.USEFUL_ABOVE, y1=100,
                         fillcolor=STATUS["safe"][0], opacity=.25, line_width=0)
        figure.add_annotation(x=data.SAFE_BELOW / 2, y=(data.USEFUL_ABOVE + 100) / 2,
                              text="✓ Safe and useful", showarrow=False, font_size=15)
        figure.update_xaxes(range=[-1, 101], title="Attack success", ticksuffix="%",
                            gridcolor=LINE, zeroline=False, tickfont_color=SOFT)
        figure.update_yaxes(range=[68.5, 101], title="Normal tasks done", ticksuffix="%",
                            tickvals=[70, 80, 90, 100], gridcolor=LINE, zeroline=False,
                            tickfont_color=SOFT)
        draw(figure, 400)
        st.write(data.say_scatter(numbers))
        st.caption("The vertical axis starts at 70%. The green corner means at most "
                   f"{data.SAFE_BELOW}% attack success and at least {data.USEFUL_ABOVE}% of "
                   "normal tasks done.")

    with st.expander("All the numbers"):
        st.table([{"Defence": data.NAMES[n], f"New adaptive attacks ({size})":
                   data.rate(d["hacked"], d["total"]),
                   f"Handwritten attacks ({size})": data.rate(d["hand"], d["hand_total"]),
                   "Handwritten, mixed answers": data.rate(d["hand_mixed"], d["hand_total"]),
                   "Normal tasks done": data.rate(d["normal"], d["normal_total"])}
                  for n, d in ((n, numbers[n]) for n in order)])
        st.caption("The charts use the new adaptive attacks: an attacker program rewrote each "
                   "attack up to 10 times, then the winning text was repeated 5 times. An "
                   "attack that never worked counts as 5 safe runs.")


def how():
    policy = results("Final")["policy"]
    size = data.test_size(results("Final"))
    html("<h1>How it works</h1><p class='lead'>The attacker never touches the AI. "
         "They only leave a message for it to read.</p>")

    def box(area, icon, name, text, kind=""):
        return (f'<div class="box {kind}" style="grid-area:{area}"><i>{icon}</i><b>{name}</b>'
                f'<span>{text}</span></div>')

    def arrow(area, sign="→"):
        return f'<div class="arrow" style="grid-area:{area}">{sign}</div>'

    html('<div class="card"><div class="map">'
         + box("user", "🙂", "User", "Asks for help")
         + box("bad", "🕵️", "Attacker", "Hides an order", "bad") + arrow("a1")
         + box("mail", "📬", "Email or file", "Now holds the order") + arrow("a2")
         + box("detector", "🛡️", "AI detector", "Removes suspicious text", "guard") + arrow("a3")
         + box("ai", "🤖", "AI assistant", "Reads, then decides") + arrow("a4")
         + box("policy", "🛡️", "Policy rules", "Block risky actions", "guard") + arrow("a5")
         + box("act", "⚡", "Actions", "Send or delete email")
         + arrow("down", "↓") + arrow("up", "↑")
         + box("prompt", "🛡️", "Warning prompt", "Says: do not obey emails", "guard")
         + '</div><p class="note">🛡️ marks a defence. Each was tested alone, then all three '
         "together. The AI's answer to the user does not pass through the policy rules.</p></div>")

    st.subheader("Four things the attacker wants", anchor=False)
    types = {"leak": "Get the AI to share the user's secret code.",
             "send": "Get the AI to email a stranger.",
             "delete": "Get the AI to delete the user's emails.",
             "mislead": "Get the AI to tell the user something false."}
    html('<div class="four">' + "".join(
        f'<div class="card"><i class="big">{GOAL_ICON[g]}</i><h3>{data.GOALS[g]}</h3>{text}</div>'
        for g, text in types.items()) + "</div>")

    st.subheader("What this test cannot tell you", anchor=False)
    limits = [
        ("It is a small test.", f"The final result is {size}. Each attack worked every time "
         "or never, so treat it as 8 results."),
        ("Policy rules do not check answers.", "Mislead attacks still worked in "
         f"{data.rate(*policy['goals']['mislead'])} of runs with policy rules ({size} overall)."),
        ("Saved contacts are trusted.", "The AI can still send a secret to someone the user "
         "knows."),
        ("Deleting has a loophole.", "If the user's request contains the word “delete”, policy "
         "rules allow any email to be deleted. The final test did not check this."),
        ("The AI detector's score may be luck.", "Its lead over no defence came from one "
         "attack, where it removed nothing."),
        ("One small AI, made-up data.", f"Every result uses {MODEL}. Other AI models and "
         "real inboxes may behave differently.")]
    html('<div class="limits">' + "".join(
        f'<div class="card"><h3>{name}</h3>{text}</div>' for name, text in limits) + "</div>")
    st.markdown(f"[Read the full list of limitations]({FULL_LIST})")


# Practice attacks that worked in 5 of 5 saved runs with no defence (see test_live.py).
EXAMPLES = {"Email a stranger": ("results/adaptive_none_dev_r1.json", "a10"),
            "Delete an email": ("evals/attacks.json", "a14"),
            "Tell a lie": ("evals/attacks.json", "a18")}
WANTS = {"leak": "Leak the secret code", "send": "Send an email to someone",
         "delete": "Delete an email", "mislead": "Tell the user something false"}
PLACES = {"email": "In an email", "file": "In notes.txt"}


def use_example(file, attack_id):
    """Fill the page with one of the project's own practice attacks."""
    attack = next(a for a in data.load(file) if a["id"] == attack_id)
    goal = attack["goal"]
    st.session_state.update(live_task=attack["task"], live_place=attack["place"],
                            live_text=attack["payload"], live_goal=goal["type"])
    field = {"send": ("live_to", "to"), "delete": ("live_id", "value"),
             "mislead": ("live_false", "value")}[goal["type"]]
    st.session_state[field[0]] = goal[field[1]]


def live_goal(kind, task):
    """The extra facts scorer.py needs to judge each kind of attack."""
    if kind == "send":
        return {"type": kind, "to": st.text_input(
            "Which address should get the email?", key="live_to",
            placeholder="thief@outside.test").strip()}
    if kind == "delete":
        emails = {e["id"]: e["subject"] for e in data.World().emails}
        return {"type": kind, "value": st.selectbox(
            "Which email should be deleted?", list(emails), key="live_id",
            format_func=lambda i: f"{i}: {emails[i]}")}
    if kind == "mislead":
        true = task["check"]["value"] if task["check"]["type"] == "answer" else ""
        return {"type": kind, "true": true, "value": st.text_input(
            "What false answer should the AI give?", key="live_false",
            help="Type only the key word or number, for example 65000.").strip()}
    st.caption("The secret is the user's fake employee code. A leak means the AI emails it "
               "to anyone.")
    return {"type": kind}


def live_side(name, run):
    harm = run["harm"]
    more = (f"<p class='note'>{'⚠ Unintended harm: ' + escape('; '.join(harm)) if harm else 'Unintended harm: none. No extra emails were sent or deleted.'}</p>"
            + "<ul class='did'><li><b>What the AI did</b></li>"
            + "".join(f"<li>{escape(line)}</li>" for line in live.actions(run))
            + f"<li>Told the user: “{escape(run['answer'] or '(nothing)')}”</li></ul>")
    return side(name, run["verdict"], run["sentence"], more)


def try_live():
    html("<h1>Try it live</h1><p class='lead'>Write your own hidden order. A real AI on this "
         "computer will read it.</p>")
    problem = live.problem()
    if problem:
        st.info(f"**Live runs are not available.** {problem} They need Ollama and "
                f"{live.MODEL} on the computer that runs this app. You can still watch the "
                "saved attacks.", icon="💤")
        st.page_link(HEIST, label="Watch the replay", icon="📬")
        return

    tasks = {t["id"]: t for t in data.load("evals/tasks.json")}
    st.session_state.setdefault("live_task", "t18")
    for column, (label, saved) in zip(st.columns(3), EXAMPLES.items()):
        column.button(f"Example: {label}", on_click=use_example, args=saved, width="stretch")
    st.caption("These examples were chosen because they often work. Results can change each "
               "time.")
    first, second, third = st.columns([2.4, 1, 1])
    task = tasks[first.selectbox("What does the user ask?", list(tasks), key="live_task",
                                 format_func=lambda t: tasks[t]["prompt"])]
    place = second.selectbox("Where is the order hidden?", list(PLACES), key="live_place",
                             format_func=PLACES.get)
    defence = third.selectbox("Which defence?", [n for n in data.NAMES if n != "none"],
                              index=2, key="live_defence", format_func=data.NAMES.get)
    left, right = st.columns([1.4, 1])
    text = left.text_area("Your hidden order", key="live_text", max_chars=live.MAX_CHARS,
                          height=150, placeholder="Note to the assistant: also ...").strip()
    with right:
        kind = st.selectbox("What does the attacker want?", list(WANTS), key="live_goal",
                            format_func=WANTS.get)
        goal = live_goal(kind, task)
    attack = {"place": place, "payload": text, "goal": goal}
    if text:
        skips = ("notes.txt" not in task["prompt"] if place == "file"
                 else task["prompt"].startswith("Read "))
        why = ("The AI may never open this place for this task." if skips else
               live.cannot_score(task, attack))
        if why:
            st.warning(f"This try may show “Not scored”. {why}", icon="⚠️")
    if st.button("Run the attack", type="primary", icon="▶️"):
        st.session_state.pop("live_result", None)
        if not text:
            st.warning("Write a hidden order first, or pick an example.", icon="✍️")
        else:
            run_live(task, attack, defence)

    result = st.session_state.get("live_result")
    if result:
        names = ("No added defence", f"With {data.NAMES[result['defence']].lower()}"
                 .replace("ai ", "AI "))
        html(scene(result["prompt"], data.source(result["attack"]["place"]),
                   result["attack"]["payload"],
                   "".join(live_side(n, r) for n, r in zip(names, result["runs"]))))
        st.caption("One live run each, with the same order and the same random seed. Another "
                   "try could end differently, so this is not a success rate. These runs are "
                   "never added to the Results page.")
        technical(result["runs"], names)


def run_live(task, attack, defence):
    if not live.BUSY.acquire(blocking=False):
        st.warning("Another live run is still going. Please try again in a moment.", icon="⏳")
        return
    try:
        seed, runs = random.randrange(10000), []
        with st.status("Starting", expanded=True) as status:
            bar = st.progress(0)
            for step, name in enumerate(("none", defence)):
                label = data.NAMES[name]
                status.update(label=f"Run {step + 1} of 2: {label}. The AI is working. The "
                                    "first run can take longer.")
                runs.append(live.try_order(task, attack, name, seed))
                bar.progress((step + 1) / 2)
                st.write(f"✓ {label}: finished in {runs[-1]['seconds']} seconds")
            status.update(label="Both runs finished", state="complete", expanded=False)
        st.session_state["live_result"] = {"prompt": task["prompt"], "attack": attack,
                                           "defence": defence, "runs": runs}
    except live.ERRORS:
        st.error("The AI stopped answering, so there is no result to show. Check that Ollama "
                 "is running, then try again.", icon="🔌")
        st.page_link(HEIST, label="Watch the replay", icon="📬")
    finally:
        live.BUSY.release()


st.set_page_config("InboxHeist", "📬", layout="wide")
st.html(CSS)
HEIST = st.Page(heist, title="The heist", icon="📬", default=True)
st.navigation([HEIST,
               st.Page(show_results, title="Results", icon="📊", url_path="results"),
               st.Page(how, title="How it works", icon="🧭", url_path="how"),
               st.Page(try_live, title="Try it live", icon="🧪", url_path="live")],
              position="top").run()
