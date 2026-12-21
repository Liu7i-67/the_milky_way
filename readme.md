# the_milky_way

> 银河:基于 AI 对已有的家庭多端应用进行重构的项目

## 组成部分

- backend
  服务端：nestjs12+typeorm+postgresql
- frontend
  前端：react19+tailwindcss4+antd
- web
  前端构建产物：frontend 编译的产物，用于 nginx 部署
- app
  app 端：flutter
  包名 cn.llylq.the_milky_way
- weapp
  微信小程序端：taro+react+tailwindcss
- script
  公用脚本存放位置
- local
  用于存放所有调试过程中的中间产物，不会提交到线上
- env
  存放所有的 key 和环境变量，不会提交到线上
- docs
  记录所有的需求、决策
