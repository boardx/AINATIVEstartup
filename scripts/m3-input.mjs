// Synthetic public example. Never forward arbitrary browser text through the verification binding.
export const question='针对 Shopify 电商售后退货和订单退款，商家如何选择客服自动化产品或自研？'
export const audienceExample={
  question:'我要做一个百万用户画像的帮助创业企业找到突破口的用户和场景的产品，创业公司，需要制定战略',
  response:{
    position:'先为试用转化低的创业团队选出优先访谈的一组人，说明为什么。',
    workflow:'先记录团队原名单，再对照授权材料提出独立推荐，由团队核对反例。',
    experiment:'用 14 天对比相同访谈成本下两组客户实际开始付费试点的人数。',
    pivot:'推荐组没有带来更多付费试点，就缩小到单一业务场景。',
    priority:[2,1,3]
  }
}

export const enQuestion='Our investment team needs to compare startup discovery tools. How should we test coverage and the sources behind each funding round?'

export const founderExample={
  question:'我们是两人创业团队，想为跨境电商做 AI 客服，协助核对退货与退款。还没有客户，希望三个月内拿到首单。先做产品还是服务？',
  response:{
    position:'先向跨境商家的售后负责人提供可追溯的退款复核清单。',
    workflow:'比对脱敏订单和售后政策，生成建议并由主管审核后执行。',
    experiment:'抽取 20 笔历史退款订单，对照有无清单时的人工耗时和改判次数。',
    pivot:'若复核时间未减少，则先聚焦跨境退运的例外条款。',priority:[1,2,3],
    service:'若商家只接受免费试用，就先核实谁能为退款复核清单签单，否则暂缓扩大交付范围。',
    partner:'若渠道只谈分成却无法提供脱敏样本，就先约定改判反馈方式，否则暂缓接口开发。',
    product:'若售后主管只在培训时查看建议，就先验证新订单能否带来持续复查，否则暂缓开发独立工作台。'
  }
}

// Match the public code-review example. Send a deliberately different ranking
// so the delivered brief must preserve the user's chosen order independently.
export const selectedExample={
  zh:{
    question:'如何比较三款代码审查工具在合并请求中检查目录规则的能力，并验证漏报和误报？',
    response:{
      position:'先为代码审查团队核对目录规则是否能只在目标文件上生效。',
      workflow:'准备包含目标目录和例外目录的合并请求，由工程师复核误报并记录原因。',
      experiment:'两周内用 20 组合并请求对照人工审查，分别记录漏报和误报次数。',
      pivot:'若遗漏 1 个关键问题，先只试用单目录的提示功能。',
      priority:[3,1,2]
    }
  },
  en:{
    question:'How should we compare code review tools for missed pull request rules and false positives across directories?',
    response:{
      position:'Test whether a code review tool can check team rules only in the intended directories.',
      workflow:'Ask an engineer to review false positives and missed rules across comparable pull requests.',
      experiment:'Over two weeks compare 20 pull requests with manual review and count incorrect findings.',
      pivot:'If even 1 critical issue is missed, restrict the trial to suggestions for one directory.',
      priority:[3,1,2]
    }
  }
}
