"""Bind locally generated M4.2 mechanics to the trusted browser bridge."""
from generate_forward_mechanics import generate, FORWARD_PORTS, RISK_PORTS

INSTALL = r'''cfg=>{
    const readSpeedSimulation=()=>state.speedSimulation,readPreviewRivals=()=>state.rivals;
    const generated=new Function(cfg.source+'\nreturn {createForwardMechanics,createJointRisk}')();
    // The original has an undefined symbol on its disabled Tailwind branch.
    // Preserve the original failure semantics; M4.3 is a separate candidate.
    const forward=generated.createForwardMechanics(eval('({'+cfg.forwardPorts.replace('opponentControlProfile,','opponentControlProfile:(...args)=>opponentControlProfile(...args),')+'})'));
    const risk=generated.createJointRisk(eval('({'+cfg.riskPorts+'})'));
    const counts={forward:0,risk:0,joint:0};
    m51ForwardBoardState=(...args)=>{counts.forward++;return forward.m51ForwardBoardState(...args)};
    rr23ScenarioModeRisk=(...args)=>{counts.risk++;return risk.rr23ScenarioModeRisk(...args)};
    rr25JointTurnAdjustment=(...args)=>{counts.joint++;return risk.rr25JointTurnAdjustment(...args)};
    window.runtimeMechanicsCounts=counts;
}'''


def prepare(raw):
    return {'source': generate(raw).replace('export function ', 'function '),
            'forwardPorts': FORWARD_PORTS, 'riskPorts': RISK_PORTS}
